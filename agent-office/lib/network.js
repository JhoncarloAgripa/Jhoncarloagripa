// The addresses a phone on the same Wi-Fi can use to reach this PC.
const os = require('node:os');
const VIRTUAL = /vethernet|virtual|vmware|vmnet|vbox|docker|wsl|hyper-v|^br-|^veth|utun|tailscale|zerotier|loopback/i;
const rank = ip => ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2;

module.exports = () => Object.entries(os.networkInterfaces())
  .filter(([name]) => !VIRTUAL.test(name))
  .flatMap(([, list]) => list)
  .filter(a => (a.family === 'IPv4' || a.family === 4) && !a.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))
  .map(a => a.address)
  .sort((a, b) => rank(a) - rank(b));
