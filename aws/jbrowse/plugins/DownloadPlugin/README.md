# Setup

In the root `jbrowse` dir, run:

- `npm init -y`
- `npx esbuild --bundle --format=iife --global-name=GmodBBI --platform=browser node_modules/@gmod/bbi/src/index.ts --outfile=plugins/DownloadPlugin/bbi.js`