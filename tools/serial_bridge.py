import argparse
import json
import time
from typing import Any

import httpx
import serial
from serial.tools import list_ports


#open the bridge between the serial port -> backend. SO we are connecting the incoming data from the src main LOOP and then sending it over
def open_bridge(port: str, baudrate: int = 9600, base_url: str = "http://127.0.0.1:8000", timeout: float = 1.0, reset_delay: float = 2.0,) -> None:
    # TODO: Open serial.Serial(port, baudrate=baudrate, timeout=timeout) and httpx.Client(base_url=base_url) using `with` blocks
    #open up the connection to our serial port because we want to grab the incoming JSON object data coming from our src main.cpp
    #create a reusable HTTP client that is directed towards our backend server so we can send HTTP Requests because serial_bridge.py is a function script nto a browser so we use httpx.Client
    with serial.Serial(port, baudrate=baudrate, timeout=timeout) as ser, httpx.Client(base_url=base_url) as client:
        #now that we found the correct port we are trying to connect to we should prep and ensure the port is clean in two ways

        #ensure that it has finished rebooting since opening a port reboots the board and there is a delay
        time.sleep(reset_delay)

        #ensure that the loop starts on a clean and fresh line and remove any stale data that may came from the reboot
        ser.reset_input_buffer()

        try:
            while True:
                #read each incoming line as bytes
                rawLine = ser.readline()
                # for each line of valid bytes we decode into a string,
                record = parse_serial_line(rawLine)

                #if the line is not empty/blank then we
                if record is not None:
                    forward_record(record, client)



        except KeyboardInterrupt:
            print("Bridge stopped!")




#acts as a filter between the incoming serial data from MAIN to be sent to our backend because data from serial can be blank, bad JSON, and non JSON.
def parse_serial_line(raw_line: str | bytes) -> dict[str, Any] | None:
    #as we open bridge, each raw data line comes in we have to validate, these bytes will turn into string key values

    #so if the incoming raw line of data are bytes then we should decode the bytes to str
    if isinstance(raw_line, bytes):
        #each incoming serial input line is decoded into utf-8 so bytes to string
        try:
           raw_line = raw_line.decode("utf-8")

        except UnicodeDecodeError:
            return None

    #each line that has been decoded from bytes to string, we verify if a valid string so if we strip whitespace is it still a string or blank
    line = raw_line.strip()
    if not line:
        return None

    #using the cleaned verified str, we turn it into a valid json object in python which is a dict
    try:
        data = json.loads(line)

    except json.JSONDecodeError:
        return None

    #verify if its a dict this new data cleaned str we used
    if not isinstance(data, dict):
        return None

    #if it is then return it!
    return data




        




#after the raw line has been parsed and verified send/forward this to the server via POST requests
def forward_record(record: dict[str, Any], client: httpx.Client, url: str = "/telemetry") -> bool:
    #create a post requests to the localhost attached to the body is our json record we are sending
    try:
        response = client.post(url, json=record)
    except httpx.RequestError as exc:
        print("Error detected", exc)
        return False

    #verify if our post request is valid or not otherwise return false!

    if response.status_code == 201:
        print("Record was valid and it was accepted")
        return True
    else:
        print(f"{response.status_code} : {response.text}")
        return False


def find_serial_port() -> str | None:
    """Return the first likely microcontroller USB serial port, or None."""
    for port in list_ports.comports():
        device = port.device or ""
        if device.startswith("/dev/ttyACM") or device.startswith("/dev/ttyUSB"):
            return device
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Forward microcontroller JSON lines to FastAPI.")
    parser.add_argument("--port", help="Serial port path (auto-detected if omitted)")
    parser.add_argument("--baudrate", type=int, default=9600)
    parser.add_argument("--url", default="http://127.0.0.1:8000")
    args = parser.parse_args()

    port = args.port or find_serial_port()
    if not port:
        print("No microcontroller detected on /dev/ttyACM* or /dev/ttyUSB*.")
        return 1

    print(f"Connecting bridge to {port} -> {args.url}")
    open_bridge(port=port, baudrate=args.baudrate, base_url=args.url)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())