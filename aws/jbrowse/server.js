const express = require('express')
const https = require('https')
const path = require('path')

const app = express()
const CLOUDFRONT = process.env.DATA_CLOUDFRONT_HOST

if (!CLOUDFRONT) throw new Error('DATA_CLOUDFRONT_HOST is not set')

app.use('/bbproxy/:file', (req, res) => {
  const options = {
    hostname: CLOUDFRONT,
    path: `/${req.params.file}`,
    method: 'GET',
    headers: {
      'User-Agent': 'curl/8.18.0',
      'Accept': '*/*',
      Host: CLOUDFRONT,
      ...(req.headers['range'] ? { Range: req.headers['range'] } : {}),
    },
  }

  const proxy = https.request(options, (proxyRes) => {
    // Forward relevant response headers
    if (proxyRes.headers['content-range'])  res.setHeader('Content-Range',  proxyRes.headers['content-range'])
    if (proxyRes.headers['content-length']) res.setHeader('Content-Length', proxyRes.headers['content-length'])
    if (proxyRes.headers['accept-ranges'])  res.setHeader('Accept-Ranges',  proxyRes.headers['accept-ranges'])
    res.writeHead(proxyRes.statusCode)
    proxyRes.pipe(res)
  })

  proxy.on('error', (err) => res.status(500).send(err.message))
  proxy.end()
})

// Serve JBrowse static files
app.use(express.static(path.join(__dirname, '.')))

app.listen(3000, '0.0.0.0', () => console.log('JBrowse + proxy on port 3000'))
