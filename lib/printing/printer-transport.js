/*
 * Browser → thermal printer transport.
 *
 * Sends raw ESC/POS bytes to a printer over Web Bluetooth (portable BLE
 * receipt printers) or Web USB (raw USB devices), remembering the last
 * device so follow-up prints are one click.
 *
 * Browsers without these APIs (Safari, Firefox, iOS) simply report
 * "not supported" and the caller falls back to the print dialog.
 */

const SAVE_KEY = "indocia-print-device";

const BLE_SERVICES = [
  "0000ffe0-0000-1000-8000-00805f9b34fb", // common on cheap BLE printers
  "0000ff00-0000-1000-8000-00805f9b34fb", // HM-10 style
  "000018f0-0000-1000-8000-00805f9b34fb", // POS service
  "49535343-fe7d-4ae5-8fa9-9fafd205e455", // ISSC / transparent UART
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function cancelError() {
  const error = new Error("Printer selection cancelled");
  error.code = "cancel";
  return error;
}

function unsupportedError() {
  const error = new Error("Direct printing is not supported in this browser");
  error.code = "unsupported";
  return error;
}

export function isDirectPrintSupported() {
  return (
    typeof navigator !== "undefined" &&
    Boolean(navigator.bluetooth || navigator.usb)
  );
}

export function getSavedDevice() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
  } catch {
    return null;
  }
}

export function hasSavedPrinter() {
  return Boolean(getSavedDevice());
}

export function clearSavedDevice() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

function saveDevice(device) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(device));
  } catch {
    /* ignore */
  }
}

async function writeBluetooth(device, bytes) {
  if (!device.gatt) throw new Error("Device has no GATT interface");

  if (!device.gatt.connected) await device.gatt.connect();

  let characteristic = null;

  for (const serviceUuid of BLE_SERVICES) {
    try {
      const service = await device.gatt.getPrimaryService(serviceUuid);
      const characteristics = await service.getCharacteristics();
      const writable = characteristics.find(
        (c) => c.properties.write || c.properties.writeWithoutResponse,
      );

      if (writable) {
        characteristic = writable;
        break;
      }
    } catch {
      /* service not present - try the next one */
    }
  }

  if (!characteristic) throw new Error("Printer has no writable channel");

  const chunkSize = 180; // safe below the BLE ATT MTU limit

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);

    if (characteristic.writeValueWithoutResponse) {
      await characteristic.writeValueWithoutResponse(chunk);
    } else {
      await characteristic.writeValue(chunk);
    }

    await sleep(20);
  }

  await sleep(400); // let the printer finish receiving

  if (device.gatt.connected) {
    try {
      device.gatt.disconnect();
    } catch {
      /* ignore */
    }
  }

  return device.name || "printer";
}

async function pairBluetooth(bytes) {
  if (!navigator.bluetooth?.requestDevice) throw unsupportedError();

  let device;

  try {
    device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: BLE_SERVICES,
    });
  } catch (error) {
    if (error?.name === "NotFoundError") throw cancelError();
    throw error;
  }

  const name = await writeBluetooth(device, bytes);
  saveDevice({ type: "ble", id: device.id, name: device.name || name });

  return name;
}

function matchesSavedUsb(device, saved) {
  if (saved.vendorId !== undefined && device.vendorId !== saved.vendorId) {
    return false;
  }
  if (saved.productId !== undefined && device.productId !== saved.productId) {
    return false;
  }
  if (saved.serialNumber && device.serialNumber) {
    return device.serialNumber === saved.serialNumber;
  }
  return true;
}

async function writeUsb(device, bytes) {
  if (!device.opened) await device.open();
  if (!device.configuration) await device.selectConfiguration(1);

  const iface = (device.configuration?.interfaces || []).find((entry) =>
    (entry.alternate?.endpoints || []).some(
      (endpoint) => endpoint.direction === "out",
    ),
  );

  if (iface) {
    try {
      await device.claimInterface(iface.interfaceNumber);
    } catch {
      /* already claimed by the OS driver - continue */
    }
  }

  const endpoint = (device.configuration?.interfaces || [])
    .flatMap((entry) => entry.alternate?.endpoints || [])
    .find((e) => e.direction === "out" && e.type === "bulk") ||
    (device.configuration?.interfaces || [])
      .flatMap((entry) => entry.alternate?.endpoints || [])
      .find((e) => e.direction === "out");

  if (!endpoint) throw new Error("Printer has no writable USB endpoint");

  const chunkSize = 4096;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    await device.transferOut(endpoint.endpointNumber, bytes.slice(i, i + chunkSize));
    await sleep(10);
  }

  return device.productName || "printer";
}

async function pairUsb(bytes) {
  if (!navigator.usb?.requestDevice) throw unsupportedError();

  let device;

  try {
    device = await navigator.usb.requestDevice({ filters: [] });
  } catch (error) {
    if (error?.name === "NotFoundError") throw cancelError();
    throw error;
  }

  const name = await writeUsb(device, bytes);
  saveDevice({
    type: "usb",
    vendorId: device.vendorId,
    productId: device.productId,
    serialNumber: device.serialNumber || "",
    name: device.productName || name,
  });

  return name;
}

async function reconnectAndPrint(bytes, saved) {
  if (saved.type === "ble") {
    if (!navigator.bluetooth?.getDevices) throw unsupportedError();

    const devices = await navigator.bluetooth.getDevices();
    const device = devices.find((entry) => entry.id === saved.id);

    if (!device) throw new Error("Saved printer is not paired anymore");

    const name = await writeBluetooth(device, bytes);
    saveDevice({ ...saved, name: device.name || name });
    return name;
  }

  if (saved.type === "usb") {
    if (!navigator.usb?.getDevices) throw unsupportedError();

    const devices = await navigator.usb.getDevices();
    const device = devices.find((entry) => matchesSavedUsb(entry, saved));

    if (!device) throw new Error("Saved printer is not available");

    const name = await writeUsb(device, bytes);
    saveDevice({ ...saved, name: device.productName || name });
    return name;
  }

  throw unsupportedError();
}

/**
 * Print raw ESC/POS bytes. Order of attempts:
 *   1. previously saved device
 *   2. fresh pairing dialog
 * Throws { code: "cancel" | "unsupported" } - the caller falls back to
 * the browser print dialog either way.
 */
export async function printToDevice(bytes) {
  const saved = getSavedDevice();

  if (saved) {
    try {
      return await reconnectAndPrint(bytes, saved);
    } catch (error) {
      clearSavedDevice();
      if (error?.code === "cancel" || error?.code === "unsupported") throw error;
      // saved device failed - fall through and try pairing fresh
    }
  }

  if (navigator.bluetooth?.requestDevice) return pairBluetooth(bytes);
  if (navigator.usb?.requestDevice) return pairUsb(bytes);

  throw unsupportedError();
}
