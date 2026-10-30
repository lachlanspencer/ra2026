# JBrowse webpage: handoff and deployment guide

This repository documents and hosts the webpage only. Genome analysis and
CracklingPlusPlus processing happen elsewhere. This project assumes that the
required genome files have already been prepared and are ready to upload to
S3.

## 1. What this webpage does

The application is a static JBrowse Web site hosted by a Node/Express process
on EC2. JBrowse reads genome files from a separate CloudFront distribution,
which reads from a private S3 bucket.

```text
Browser
  |
  v
Frontend CloudFront --HTTP:3000--> EC2 running JBrowse
                                      |
                                      v
                              Data CloudFront
                                      |
                                      v
                              Private S3 bucket
```

There are two different CloudFront distributions:

- **Frontend CloudFront** — the public webpage URL.
- **Data CloudFront** — serves FASTA, BigBed, and annotation files from S3.

The frontend CloudFront distribution uses the EC2 instance as a VPC origin.
The data CloudFront distribution uses S3 as its origin. The data distribution
does not use the EC2 instance or port `3000`.

## 2. Files used by the webpage

The important application files are in `aws/jbrowse/`:

| File or directory | Purpose |
| --- | --- |
| JBrowse static files | `index.html`, JavaScript, CSS, and assets |
| `config.json` | Assemblies, tracks, and data URLs |
| `config.template.json` | Starting point for a new `config.json` |
| `server.js` | Serves the webpage on port `3000` |
| `proxy.js` | Optional standalone range proxy on port `3001` |
| `ecosystem.config.cjs` | PM2 process definition |
| `plugins/` | Custom JBrowse behaviour |
| `package.json` | Express dependency for the Node servers |

The JBrowse static application bundle is created by the JBrowse CLI. The
repository's custom files need to be copied into the same directory as that
bundle.

## 3. AWS resources

### 3.1 Private S3 data bucket

Create an S3 bucket for the already-prepared genome assets. Enable:

- Block Public Access
- Default encryption
- Versioning if the data is difficult to reproduce
- Lifecycle rules if old data should expire

The bucket should contain objects such as:

```text
stony_coral.fna
stony_coral.fna.fai
stony_coral.bb
stony_coral.annotations.gff.gz
stony_coral.annotations.gff.gz.tbi
stony_coral.annotations.gff.gz.ix
stony_coral.annotations.gff.gz.ixx
stony_coral.annotations.gff.gz_meta.json
```

Annotation files are optional, but all annotation sidecar files must be
uploaded together.

Configure S3 CORS for browser range requests:

```json
[
  {
    "AllowedHeaders": ["Range", "Origin", "Accept"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedOrigins": ["*"],
    "ExposeHeaders": ["Content-Length", "Content-Range", "Accept-Ranges"]
  }
]
```

Once the frontend has a stable domain, replace `*` with that origin if
appropriate.

### 3.2 Data CloudFront distribution

Create a CloudFront distribution with the S3 bucket as its origin.

Use Origin Access Control so the S3 bucket remains private. Configure the
distribution to support byte-range requests. The hostname of this distribution
is used in `config.json` for every genome file URL.

### 3.3 Frontend EC2 instance

Create an Ubuntu EC2 instance with:

- A key pair for SSH, if required
- An Elastic IP or stable address for administration, if required
- A security group with the inbound rules shown below

The Elastic IP is not normally the CloudFront origin when using a VPC origin.
CloudFront connects to the EC2 instance through its private VPC connection.

#### EC2 security-group rules

Add these rules to the security group attached to the EC2 instance:

| Direction | Type | Protocol | Port | Source | Purpose |
| --- | --- | --- | ---: | --- | --- |
| Inbound | SSH | TCP | 22 | Your administrator IP address as `/32` | SSH administration |
| Inbound | Custom TCP | TCP | 3000 | CloudFront VPC-origin service security group | JBrowse webpage |

For the SSH rule, choose **My IP** in the EC2 console where possible. Do not
use `0.0.0.0/0` for SSH unless there is no alternative.

For the port `3000` rule, use the AWS-managed security group created for the
VPC origin, normally named:

```text
CloudFront-VPCOrigins-Service-SG
```

Alternatively, use the AWS-managed CloudFront origin-facing prefix list as the
source. Do not use the frontend CloudFront distribution ID, the data
CloudFront distribution ID, or the Elastic IP as the source of this rule.

The instance security group normally keeps its default outbound rule:

```text
Outbound: All traffic, destination 0.0.0.0/0
```

If the subnet uses custom network ACLs, allow return traffic on ephemeral TCP
ports `1024–65535`.

### 3.4 Frontend CloudFront distribution

Create a CloudFront VPC origin using the EC2 instance ARN. Wait until the VPC
origin is `Deployed`, then create or update the frontend distribution:

```text
Origin: EC2 VPC origin
Origin protocol: HTTP
Origin port: 3000
Viewer protocol: Redirect HTTP to HTTPS
```

When creating the distribution, select the VPC origin as the origin for the
default cache behavior. Do not select the S3 data origin for this distribution.
The default root object should be:

```text
index.html
```

The frontend distribution's hostname is the URL users open in a browser.

## 4. Install the webpage on EC2

### 4.1 Install Node.js

Connect to the EC2 instance using the AWS console or SSH. For an Ubuntu AMI,
the default username is usually `ubuntu`:

```bash
chmod 400 /path/to/key.pem
ssh -i /path/to/key.pem ubuntu@ELASTIC_IP
```

Replace `ELASTIC_IP` with the Elastic IP attached to the instance. The Elastic
IP is used here as a stable administration address; it is not the CloudFront
VPC-origin address.

Once connected, install Node.js:

```bash
sudo apt update
sudo apt install -y curl
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.bashrc
nvm install node
```

### 4.2 Create the JBrowse Web directory

Install the JBrowse CLI and create the static JBrowse bundle:

```bash
npm install -g @jbrowse/cli
mkdir -p ~/aws/jbrowse
cd ~/aws/jbrowse
jbrowse create jbrowse2
```

This creates the directory:

```text
~/aws/jbrowse/jbrowse2/
```

It should contain `index.html` and the JBrowse JavaScript assets.

### 4.3 Copy this project's files into JBrowse

From the local development machine, copy the contents of this repository's
`aws/jbrowse/` directory into the existing JBrowse directory:

```bash
scp -i /path/to/key.pem \
  -r aws/jbrowse/. \
  ubuntu@EC2_PUBLIC_IP:/home/ubuntu/aws/jbrowse/jbrowse2/
```

The final directory should contain all of these together:

```text
~/aws/jbrowse/jbrowse2/
├── index.html
├── assets/
├── config.json
├── server.js
├── proxy.js
├── ecosystem.config.cjs
├── package.json
└── plugins/
```

Do not create a nested `jbrowse/` directory inside `jbrowse2/`. `server.js`
serves its own directory, so `index.html` and `server.js` must be siblings.

### 4.4 Configure the data distribution

The Node servers require the data CloudFront hostname:

```bash
cd ~/aws/jbrowse/jbrowse2
export DATA_CLOUDFRONT_HOST='data-distribution.cloudfront.net'
```

This must be the **data** distribution, not the frontend distribution.

Create the JBrowse configuration from the template:

```bash
cp config.template.json config.json
```

Edit `config.json` and replace:

```text
${DATA_CLOUDFRONT_HOST}
${GENOME_ID}
${GENOME_NAME}
```

For example:

```text
${DATA_CLOUDFRONT_HOST} → d123.cloudfront.net
${GENOME_ID}            → stony_coral
${GENOME_NAME}          → Stony Coral
```

Use the same genome name for the assembly `name` and every `assemblyNames`
entry. JBrowse requires those values to match. Do not leave placeholders in
the final `config.json`.

### 4.5 Install dependencies and start PM2

```bash
cd ~/aws/jbrowse/jbrowse2
npm install
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

Run the command printed by `pm2 startup` with `sudo`.

Confirm the services:

```bash
pm2 status
pm2 logs jbrowse
curl -i http://127.0.0.1:3000/
```

The local curl command should return the JBrowse HTML page with `HTTP/1.1 200
OK`. If it returns `Cannot GET /`, the static JBrowse files are not in the
same directory as `server.js`.

## 5. Open and verify the webpage

The browser URL is the **frontend** CloudFront hostname:

```text
https://frontend-distribution.cloudfront.net
```

The data CloudFront hostname is only used inside `config.json` and
`DATA_CLOUDFRONT_HOST`.

Verify the frontend distribution:

```bash
curl -I https://frontend-distribution.cloudfront.net
```

Verify a data object after it has been uploaded:

```bash
curl -I https://data-distribution.cloudfront.net/stony_coral.fna
curl -i -H 'Range: bytes=0-63' \
  https://data-distribution.cloudfront.net/stony_coral.fna
```

The range request should return `206 Partial Content`.

Then check in the browser:

1. The page loads through the frontend CloudFront URL.
2. The expected assembly is available.
3. The reference sequence loads.
4. The BigBed track loads after its S3 objects are uploaded.
5. Gene search works if annotations are present.
6. Guide filtering and CSV download work.

## 6. Updating the webpage

For a configuration change:

1. Edit `config.json` locally.
2. Copy it to `~/aws/jbrowse/jbrowse2/config.json` on EC2.
3. Hard-refresh the browser.
4. Invalidate `/config.json` in the frontend CloudFront distribution if the
   old configuration is cached.

For plugin or server changes:

1. Copy the changed files into the EC2 JBrowse directory.
2. Run `npm install` if `package.json` changed.
3. Restart PM2:

```bash
pm2 restart ecosystem.config.cjs
pm2 save
```
