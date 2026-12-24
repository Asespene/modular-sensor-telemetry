import json
import math


#check if our JSON record contains these keys, these are needed for a valid telemtry record
REQUIRED_FIELDS = [
    "schema_version",
    "device_id",
    "sequence",
    "uptime_ms",
    "sensor_id",
    "sensor_type",
    "metric",
    "unit",
    "quality",
    "value",
]

#check if each keys contain these certain values since our key values must be these.
SUPPORTED_SCHEMA_VERSION = 1
ALLOWED_QUALITIES = {"ok", "unavailable"}

#dictionary for sensor specs supported
SENSOR_SPECS = {
    "potentiometer": {"metric": "raw_adc", "unit": "count", "min": 0, "max": 1023},
    "motion": {"metric": "motion_detected", "unit": "state", "min": 0, "max": 1},
    "rain": {"metric": "rain_detected", "unit": "state", "min": 0, "max": 1},
}




#make sure bool value is not seen or processed as an int
#needs to return to ensure value is an int and not a bool
def is_strict_int(value): 
    #if value is an integer and not a bool then return true otherwise return false
    validInteger = isinstance(value, int) and not isinstance(value, bool)

    return validInteger

def describe_value(value) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return f"boolean {json.dumps(value)}"
    if isinstance(value, int):
        return f"integer {value}"
    if isinstance(value, float):
        return f"number {value}"
    if isinstance(value, str):
        return f"string {json.dumps(value)}"
    if isinstance(value, list):
        return "array"
    if isinstance(value, dict):
        return "object"
    return type(value).__name__

#takes in a telemetry record, validate it and returns any errors in a list. If no error, return empty
def validate_record(record) -> list[str]:
    errors = []

    spec = None

    #check if the record is a JSON object, otherwise known as containing key value pairs(dictionary)
    if (not isinstance(record, dict)):
        errors.append(f"record must be a JSON object; received {describe_value(record)}.")
        return errors

    #check each required fields
    for fields in REQUIRED_FIELDS:
        if fields not in record:
            errors.append(f"{fields} is missing.")
    #if we are missing some required fields then our error list has to be not empty if its not return the error list!
    if (errors): return errors

    #check each supported key values
    #check if schema_version is a integer
    if (not is_strict_int(record['schema_version'])):
        errors.append(f"schema_version must be an integer; received {describe_value(record['schema_version'])}.")
    else:
        #is an integer but check if its supported
        if (record['schema_version'] != SUPPORTED_SCHEMA_VERSION):
            errors.append(f"schema_version must be {SUPPORTED_SCHEMA_VERSION}; received {record['schema_version']}.")

    #check device_id
    if (not isinstance(record['device_id'], str)):
        errors.append(f"device_id must be a string; received {describe_value(record['device_id'])}.")
    else:
        if (record['device_id'].strip() == ""):
            errors.append("device_id must be a non-empty string.")

    #check sequence
    if (not is_strict_int(record['sequence'])):
        errors.append(f"sequence must be an integer; received {describe_value(record['sequence'])}.")
    else:
        if (record['sequence'] < 0):
            errors.append(f"sequence must be >= 0; received {record['sequence']}.")

    #check uptime_ms
    if (not is_strict_int(record['uptime_ms'])):
        errors.append(f"uptime_ms must be an integer; received {describe_value(record['uptime_ms'])}.")
    else:
        if (record['uptime_ms'] < 0):
            errors.append(f"uptime_ms must be >= 0; received {record['uptime_ms']}.")

    #check sensor_id
    if (not isinstance(record['sensor_id'], str)):
        errors.append(f"sensor_id must be a string; received {describe_value(record['sensor_id'])}.")
    else:
        if (record['sensor_id'].strip() == ""):
            errors.append("sensor_id must be a non-empty string.")

    #check sensor type and look up its contract spec
    if (not isinstance(record['sensor_type'], str)):
        errors.append(f"sensor_type must be a string; received {describe_value(record['sensor_type'])}.")
    else:
        spec = SENSOR_SPECS.get(record['sensor_type'])
        if (spec is None):
            errors.append(f"sensor_type must be one of {sorted(SENSOR_SPECS)}; received {json.dumps(record['sensor_type'])}.")

    #check metric
    if (not isinstance(record['metric'], str)):
        errors.append(f"metric must be a string; received {describe_value(record['metric'])}.")
    else:
        if (spec is not None and record['metric'] != spec['metric']):
            errors.append(f"metric must be '{spec['metric']}'; received {json.dumps(record['metric'])}.")

    #check unit
    if (not isinstance(record['unit'], str)):
        errors.append(f"unit must be a string; received {describe_value(record['unit'])}.")
    else:
        if (spec is not None and record['unit'] != spec['unit']):
            errors.append(f"unit must be '{spec['unit']}'; received {json.dumps(record['unit'])}.")

    #check quality
    if (not isinstance(record['quality'], str)):
        errors.append(f"quality must be a string; received {describe_value(record['quality'])}.")
    else:
        if (record['quality'] not in ALLOWED_QUALITIES):
            errors.append(f"quality must be one of {sorted(ALLOWED_QUALITIES)}; received {json.dumps(record['quality'])}.")

    #check the cases between quality and value 
    if (record['quality'] == "ok"):
        #check if value is None
        if (record['value'] is None):
            errors.append("value must be numeric for quality 'ok'; received null.")
        else:
            is_number = is_strict_int(record['value']) or isinstance(record['value'], float)
            #check if value is an int/float and not a bool
            if (not is_number):
                errors.append(f"value must be numeric for quality 'ok'; received {describe_value(record['value'])}.")
            elif (not math.isfinite(record['value'])):
                errors.append(f"value must be finite for quality 'ok'; received {record['value']}.")
            elif (spec is not None and (record['value'] < spec['min'] or record['value'] > spec['max'])):
                #make sure it's within the sensor's allowed range
                errors.append(f"value must be between {spec['min']} and {spec['max']} for quality 'ok'; received {record['value']}.")
    elif (record['quality'] == "unavailable"):
        #if quality is unavailable then value must be None
        if (record['value'] is not None):
            errors.append(f"value must be null for quality 'unavailable'; received {describe_value(record['value'])}.")

    return errors