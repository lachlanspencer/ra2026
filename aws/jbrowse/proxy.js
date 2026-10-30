const express = require('express')
const https = require('https')

const app = express()
const CLOUDFRONT = process.env.DATA_CLOUDFRONT_HOST

if (!CLOUDFRONT) throw new Error('DATA_CLOUDFRONT_HOST is not set')

app.use('/bbproxy/:file', (req, res) => {
  const options = {
    hostname: CLOUDFRONT,
    path: `/${req.params.file}`,
    method: req.method,
    headers: {
      // Forward range header for byte-range requests
      ...(req.headers.range ? { Range: req.headers.range } : {}),
    },
  }

  const proxy = https.request(options, (proxyRes) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Range, Origin')
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges')
    res.writeHead(proxyRes.statusCode, proxyRes.headers)
    proxyRes.pipe(res)
  })

  proxy.on('error', (err) => res.status(500).send(err.message))
  proxy.end()
})

app.options('/bbproxy/:file', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Range, Origin')
  res.setHeader('Access-Control-Max-Age', '3600')
  res.sendStatus(204)
})

app.listen(3001, () => console.log('BB proxy on port 3001'))
