#!/bin/bash
set -e

echo "Available CPUs:"
nproc

echo "Memory:"
free -h 

mkdir ./working/genomes

echo "Downloading genome..."
aws s3 cp s3://cracklingplusplus-696717483256-ap-southeast-2-an/mexican_treefrog_genome.fna ./working/genomes

mkdir ./working/genomes/mexican_treefrog
bowtie2-build --threads 2 ./working/genomes/mexican_treefrog_genome.fna ./working/genomes/mexican_treefrog

./working/CracklingPlusPlus/build/ExtractOfftargets/ExtractOfftargets ./working/genomes/mexican_treefrog/mexican_treefrog_offtargets.txt ./working/genomes/mexican_treefrog_genome.fna

echo "Genomes:"

ls ./working/genomes/mexican_treefrog

# echo "Running crackling++..."
# /app/crackling/bin/crackling++ \
#     --input ./working/genomes/mexican_treefrog_genome.fna \
#     --output ./working/genomes/mexican_treefrog_genome.txt

# echo "Uploading results..."
# aws s3 cp /data/output.txt s3://your-bucket/results/output.txt

# echo "Done!"