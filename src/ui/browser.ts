import { isWebBluetoothAvailable } from '../transport/webBluetooth'

export function browserSupport() {
  return {
    bluetooth: isWebBluetoothAvailable(),
    secure: window.isSecureContext,
    ios:
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent)),
  }
}
