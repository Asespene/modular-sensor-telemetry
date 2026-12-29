from datetime import datetime, timezone


from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect, Query
from fastapi.responses import JSONResponse

from contextlib import asynccontextmanager

from backend.validation import validate_record
from backend.storage import DEFAULT_DB_PATH, DEFAULT_HISTORY_LIMIT, MAX_HISTORY_LIMIT, init_db, insert_telemetry, get_latest_record, get_history, get_latest_all_sensors
from backend.ws_manager import ConnectionManager


DB_PATH = DEFAULT_DB_PATH


@asynccontextmanager
#assigns a function as a manager for our backend, it will start  before we open up our server to ensure db is initialized and it will start again once we shutdown the server to clean up anything
#before yield is the initial setup and after yield is the cleanup, otherwise it pauses in the middle and allows the server to do its work
#takes our app instance
async def lifespan(app: FastAPI):
    init_db(DB_PATH)

    yield
    

#function call for our manager function once this is seen it runs the loc before yield
app = FastAPI(lifespan=lifespan)


@app.get("/health")
async def health():
    return {"status": "ok"}


#grabbing the raw JSON file of data, validate, the insert into our db
@app.post("/telemetry")
async def writeTelemetryRecord(request: Request):
    try:
        telemetryRecord = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON Format")

    errors = validate_record(telemetryRecord)

    #if errors is not empty meaning it contains errors
    if (errors):
        return JSONResponse(status_code=422, content={"detail": "Validation Failed!", "errors": errors})

    #the validated fields from the request sent at this time
    #if no error ecountered these are all the fields that passed
    accepted_record = {
        **telemetryRecord, 
        "received_at": datetime.now(timezone.utc).isoformat(),
    }

    #insert the validated and accepted record and of course the index of the row we just inserted
    latestRow = insert_telemetry(accepted_record, DB_PATH)

    #send the accepted json over the socket
    await manager.broadcast(accepted_record)
    
    return JSONResponse(status_code=201, content={"row_id": latestRow, "accepted_record": accepted_record})


#read door to our backend.
#fetch the latest record row of the specific sensor/device
@app.get("/devices/{device_id}/sensors/{sensor_id}/latest")
async def fetchTelemetryLatest(device_id: str, sensor_id: str) -> dict:
    latestRecord = get_latest_record(device_id, sensor_id, DB_PATH)

    if (not latestRecord):
        raise HTTPException(status_code=404, detail="Record Data Not Found!")

    return latestRecord


#endpoint for our get history function from storage.py
#Query function results into a 422 since its a FastApi exception when it violates the condition inside our int = Query()
@app.get("/devices/{device_id}/sensors/{sensor_id}/history")
async def fetchTelemetryHistory(device_id: str, sensor_id: str, limit: int = Query(default=DEFAULT_HISTORY_LIMIT, ge=1, le=MAX_HISTORY_LIMIT)) -> list[dict]:
    historyRecord = get_history(device_id, sensor_id, limit, DB_PATH)

    if (not historyRecord):
        raise HTTPException(status_code=404, detail="Record Data Not Found!")

    return historyRecord


#WS endpoint, where clients requests to be in the active connection
manager = ConnectionManager()

@app.websocket("/ws")
async def webSocket_endpoint(websocket: WebSocket) -> None:
    await manager.connect(websocket)

    try:
        while manager.active_connections is not None:
            #incoming record from our client
            data = await websocket.receive_json()
    except WebSocketDisconnect:
        manager.disconnect(websocket)

        

#endpoint for returning the latest record for every sensor in the current database
@app.get("/sensors/latest")
async def fetchAllTelemetryLatest() -> list[dict]:
    return get_latest_all_sensors(DB_PATH)