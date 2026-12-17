#!/usr/bin/env node
// Usage:
// token=`./generate_jwt.mjs .secret '{"version":"1","userId":"'${name}'","name":"'${name}'"}'`

import { SignJWT } from 'jose';
import { readFile } from 'node:fs/promises';

const secret = await readFile(process.argv[2]);
const payload = JSON.parse(process.argv[3]);

const jwt = await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .sign(secret);

console.log(jwt);
