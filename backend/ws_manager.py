from fastapi import FastAPI, WebSocket, WebSocketDisconnect


#class for dealing with multiple clients!
class ConnectionManager():
    #handles placing each active ws connection in a list, so if a client connects to our ws put it in our list
    def __init__(self) -> None:
        #when we activate our ws, we turn on our ws manager and this is the first thing that runs which is an empty list of WebSocket objects that will represent active connections
        #im assuming self.active is like an object member var where the ConnectionManager object stores a memeber var of active connection lists
        self.active_connections: list[WebSocket] = []

    #async since multiple clients can requests to connect and we don't have to process one client at a time but instead parallel
    async def connect(self, websocket: WebSocket) -> None:
        #for the incoming websocket object, accept its handshake
        await websocket.accept()

        #add to our list of active connections to manage
        self.active_connections.append(websocket)

    #disconnect a specific active connection, verify if already removed
    def disconnect(self, websocket: WebSocket) -> None:
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

        return

    #sending a JSON to every active connection, this is the process of us sending telemetry data to each active connection. 
    #each data is a JSON which is a dict
    async def broadcast(self, message: dict) -> None:
        #loop through each connection and send json record
        #if failed to send remove conn

        failedConn = []

        for conn in self.active_connections:
            #list of failed conn that we need to remove
            try:
                #for each connection attempt to send a JSON record
                await conn.send_json(message)
            except Exception:
                #if this conn failed to be sent then we put it in the list of failedConn to be removed!
                failedConn.append(conn)

        #once we iterated through each connection, we have made a failed conn list that we need to remove
        for conn in failedConn:
            #if the conn is ones that failed remove!
            if conn in self.active_connections:
                self.active_connections.remove(conn)
                #also disconnect it
                self.disconnect(conn)
        
        



