#!/usr/bin/env bash
set -euo pipefail

# Prepare a GFF3 annotation file for the JBrowse track and its gene-name search.
#
# Usage:
#   scripts/prepare_jbrowse_annotations.sh input.gff output-directory
#
# The output files are named to match aws/jbrowse/config.json. Upload every file
# in output-directory to the same S3/CloudFront prefix as stony_coral.fna.

if [[ $# -ne 2 ]]; then
  echo "Usage: $0 input.gff output-directory" >&2
  exit 64
fi

input_gff=$1
output_dir=$2
output_gff="$output_dir/stony_coral.annotations.gff.gz"

for command in jbrowse bgzip tabix; do
  command -v "$command" >/dev/null || {
    echo "Missing required command: $command" >&2
    exit 69
  }
done

mkdir -p "$output_dir"
jbrowse sort-gff "$input_gff" | bgzip -c > "$output_gff"
tabix -f -p gff "$output_gff"

# This creates .ix, .ixx, and _meta.json beside the compressed annotation file.
jbrowse text-index \
  --file "$output_gff" \
  --fileId stony_coral_gene_annotations \
  --out "$output_dir" \
  --attributes=Name,ID,gene_name,gene_id

echo "Prepared annotation assets in: $output_dir"
echo "Upload these files beside stony_coral.fna:"
find "$output_dir" -maxdepth 1 -type f -printf '  %f\n' | sort
