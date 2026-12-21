// Path: ums-app/src/utils/uuid.ts
// Purpose: UUIDv7 generator for the Tenders pipeline entity IDs based (DEC-089).
// Version: 0.4.0

export function umsUuidv7(): string {
    const now = Date.now();
    const timeBytes = new Uint8Array(6);
    let t = now;
    for (let i = 0; i < 6; i++) {
        timeBytes[i] = t % 256;
        t = Math.floor(t / 256);
    }
    const rand = new Uint8Array(10);
    crypto.getRandomValues(rand);
    const bytes = new Uint8Array(16);
    bytes.set(timeBytes, 0);
    bytes.set(rand, 6);
    bytes[6] = (bytes[6] & 0x0f) | 0x70;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}