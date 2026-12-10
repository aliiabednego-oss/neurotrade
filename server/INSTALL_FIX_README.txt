NeuroTrade V8.9 install fix

This server's server.js imports dotenv and express. It does not import Prisma.
Prisma dependencies have therefore been removed from server/package.json to avoid an unnecessary Prisma engine download during npm install.

Windows steps:
1. Extract this project to a new folder.
2. Open Command Prompt in NeuroTrade_V7\server.
3. Run:
   taskkill /F /IM node.exe
   rmdir /s /q node_modules
   npm cache verify
   npm install --registry=https://registry.npmjs.org/ --fetch-retries=5 --fetch-timeout=120000
   npm start

If rmdir says the folder does not exist, continue. If npm install still reports ECONNRESET, it is a network/registry connection issue; try another network or temporarily disable a VPN/proxy, then repeat npm install.
