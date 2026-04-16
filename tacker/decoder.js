
// v3 to v4 compatibility wrapper
function decodeUplink(input) {
	return {
		data: Decode(input.fPort, input.bytes, input.variables)
	};
}

function encodeDownlink(input) {
	return {
		bytes: Encode(input.fPort, input.data, input.variables)
	};
}

// Decode decodes an array of bytes into an object.
//  - fPort contains the LoRaWAN fPort number
//  - bytes is an array of bytes, e.g. [225, 230, 255, 0]
//  - variables contains the device variables e.g. {"calibration": "3.5"} (both the key / value are of type string)
// The function must return an object, e.g. {"temperature": 22.5}
function Decode(fPort, bytes) {
  var params = {
    "bytes": bytes
  };

  bytes = bytes.slice(bytes.length-11);

  if ((bytes[0] & 0x8) === 0) {
    params.gnss_fix = true;
  } else {
    params.gnss_fix = false;
  }

  if ((bytes[0] & 0x2) === 0) {
    params.mode = "stationary";
  } else {
    params.mode = "moving";
  }

  if ((bytes[0] & 0x1) === 0) {
    params.button = false;
  } else {
    params.button = true;
  }

  params.battery = (25 + (bytes[1] & 0x0f)) / 10.0;
  params.temperature = (bytes[2] & 0x7f) - 32;
  params.accuracy = Math.pow(2, parseInt(bytes[10] >> 5) + 2);

  bytes[10] &= 0x1f;
  if ((bytes[10] & (1 << 4)) !== 0) {
    bytes[10] |= 0xe0;
  }
  bytes[6] &= 0x0f;

  params.latitude = (bytes[6] << 24 | bytes[5] << 16 | bytes[4] << 8 | bytes[3]) / 1000000;
  params.longitude = (bytes[10] << 24 | bytes[9] << 16 | bytes[8] << 8 | bytes[7]) / 1000000;
  params.port=fPort;
  return params;
}

function Encode(fPort, obj) {
  var bytes = [0x0, 0x0, 0x0]
  if (obj["command"] == "moving_interval") {
    bytes[0] = 0x00;
  }else if (obj["command"] == "stationary_interval") {
    bytes[0] = 0x01;
  }else if (obj["command"] == "moving_timeout") {
    bytes[0] = 0x02;
  }
  bytes[1] = obj["value"] & 0xff;
  bytes[2] = (obj["value"] >> 8) & 0xff;
  return bytes;
}
