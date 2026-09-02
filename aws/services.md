# CracklingPlusPlus Web Frontend

This project is a collection of Amazon Web Services, to facilitate a web frontend for the research project [CracklingPlusPlus](https://github.com/bmds-lab/CracklingPlusPlus/tree/main). This web project aims to provide a single link to a website, that when clicked, opens a website that contains genome data generated from the CracklingPlusPlus tool. The website will provide the user a simple to use and understand graphical tool to search the genome. Additional features are included:

## Features

- [x] https
- [x] No login
- [x] Supports multiple genomes
- [x] Download genome range as csv
- [x] Colour-code guides based on pre-determined quality
- [x] Hide sequence in main window
    - [x] Hide guides based on quality
    - [x] Else, shorten names in display
- [x] Select guide based on location and quality
    - [x] Quality
    - [x] Location
- [x] Dynamically select guides based on options (i.e. guides with an off-target score > x)
    - [x] Sliders
    - [ ] Else, separate tracks
- [ ] Hosting environment requirements

## Frontend AWS Model

```mermaid
graph TD;
    JBrowse2--Request Supported Genome-->S3;
    S3--Supported Genome Data-->JBrowse2;
```
~~Batch--Pre-Computed Genomic Data-->S3;~~

## AWS Services

There are four AWS services used in this web project, namely an EC2 instance, an S3 bucket, and two cloudfront distributions.

### EC2

An EC2 instance is used to host the website. The project [JBrowse2](https://jbrowse.org/jb2/) is chosen as the website. This AWS instance runs continuously and provides a single URL.

#### Model

```mermaid
graph TD;
    User--Selects Supported Genome-->JBrowse2;
    JBrowse2--Request Genome Data-->Database;
    Database--Genomic Data-->JBrowse2;
```

#### JBrowse2
JBrowse2 was chosen as it eliminates the need for a custom website, it is specifically made as a genome browser which matches the overall project perfectly, and it is a very popular choice for a genome broswer.

#### Setup

- A public IP address is required so external users are able to access. 
- An Ubuntu AMI is used.
- JBrowse is setup on EC2 following this [guide](https://jnicolaus.com/tutorials/2023-11-07-jbrowse2-EC2/).

### S3

An S3 bucket is used to store all the genomic data to be displayed in the website. So the website can access the S3 bucket, a Cloudfront Content Delivery Network (CDN) is used.

#### Model

```mermaid
graph TD;
    Website--Request Genome Data-->CloudFront;
    CloudFront--Retrieve Data-->S3;
    CloudFront--Data-->Website;
```

#### Setup

- CORS configuration:
```json
[
    {
        "AllowedHeaders": [
            "*"
        ],
        "AllowedMethods": [
            "GET",
            "HEAD"
        ],
        "AllowedOrigins": [
            "*"
        ],
        "ExposeHeaders": [
            "Content-Length",
            "Content-Range",
            "Accept-Ranges"
        ]
    }
]
```
- Block all public access

### CloudFront

A CloudFront distribution is used to connect the EC2 instance with the S3 bucket, and another one to faciliate https traffic for the frontend.

An AWS S3 bucket is a simple database, it requires a CDN to allow other AWS services to access it.

To setup https without a domain, a CloudFront distribution is used with an ElasticIP to connect to the EC2 instance.

#### Setup

- S3 Origin domain
- ElasticIP

---

### Deprecated

#### AWS Batch

The CracklingPlusPlus tool takes a genome `Fasta` file, and after a few compilation steps that take a long time, outputs a text file. This text file gets converted into a file format that is used by the JBrowse2 instance, namely as `bigBed` file.

##### Model

```mermaid
stateDiagram-v2
    fna-->Bowtie2
    fna: Genome Fasta File
    state Bowtie2 {
        [*]-->bowtie
        bowtie: Bowtie2 Files
    }
    fna-->ExtractOffTargets
    state ExtractOffTargets {
        [*]-->offtargets1
        offtargets1: Off Targets
    }
    ExtractOffTargets-->ISSLCreateIndex
    state ISSLCreateIndex {
        offtargets2: Off Targets
        slice: Slice Config
        slice-->issl
        offtargets2-->issl
        issl: ISSL Index File
    }
    ISSLCreateIndex-->CracklingPlusPlus
    state CracklingPlusPlus {
        config-->crackling1
        config: Config File .ini
        crackling1: CracklingPlusPlus Output File .txt
    }
    CracklingPlusPlus-->convert
    convert: Convert
    state convert {
        crackling2-->bigbed
        crackling2: CracklingPlusPlus Output File .txt
        bigbed: bigBed File
    }
    convert-->Database
```

##### Setup

Using the wizard, an ECS Fargate Batch instance was made.

###### Job Definition

- Use the Dockerfile in this folder.
- Create an execution role ARN in IAM:
  - S3 access policy with: GetObject, PutObject, ListBucket access, and add `.fna` resource access
- `AmazonECSTaskExecutionRolePolicy`: This was made when creating the Batch with the wizard.