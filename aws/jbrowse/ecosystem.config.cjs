module.exports = {
  apps: [
    { name: 'jbrowse', script: './server.js', env: { NODE_ENV: 'production' } },
    { name: 'bbproxy', script: './proxy.js', env: { NODE_ENV: 'production' } },
  ],
}
