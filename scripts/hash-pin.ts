import { hashPin } from "../src/lib/auth";
const pin = process.argv[2];
if (!pin || !/^\d{4,8}$/.test(pin)) { console.error("Usage: npm run hash-pin -- <4-8 digit PIN>"); process.exit(1); }
console.log(hashPin(pin));
