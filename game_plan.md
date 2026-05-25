# CracklingPlusPlus Visualisation (https://github.com/bmds-lab/CracklingPlusPlus)

CracklingPlusPlus is a C++ tool that takes a genome stored in a `fasta` `.fna` file and produces a simple, searchable output.

## Model

There will be three AWS containers involved in this frontend project, namely:

- An EC2 instance containing CracklingPlusPlus.
    - This instance will largely be used to pre-compute data (potentially user triggered if needed, but there are issues with computation time)
    - JBrowse requires a certain file type, not `.txt`, so this container should also convert to `BigBed` format `.bed`.
- An S3 instance database to store indexible output data from CracklingPlusPlus.
- An EC2 instance that hosts a public JBrowse web page.

When a user navigates to the JBrowse webpage and searches for a supported genome, the JBrowse EC2 instance will retrieve data from the S3 instance, and display it.

### CracklingPlusPlus Method

1. Download a genome `fasta` file.
2. Build `Bowtie` index from the genome.
    - `bowtie2-build --threads 128 input-file output-file`
    - For example: `bowtie2-build --threads 8 frog.fna output` - Make sure `output/` exists
3. Extract Off Targets with: `CracklingPlusPlus/build/ExtractOffTargets/ExtractOffTargets offtargets.txt genome.fna` - This will take a long time, hours the first time I ran it.
4. Create ISSL index with: `CracklingPlusPlus/build/ISSLCreateIndex/ISSLCreateIndex offtarget-sites slice-config sequence-length output-file`
    - Where:
    ```
    offtarget-sites: A text file containing off-target sites. e.g. offtargets.txt

    slice-config: A text file containing a set of slice configurations (See samples folder in repository). e.g. slice.txt

    sequence-length: The length of an off-target site

    output-file: A filepath to save the ISSL index
    ```
5. Run CracklingPlusPlus with: `CracklingPlusPlus config-file`
    - Copy `test_config.ini` from `CracklingPlusPlus/samples/`, update paths as appropriate.

### FAI

`samtools faidx genome.fna | head`