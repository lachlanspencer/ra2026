#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

genome=$1

if [[ $genome != "" ]]; then
    echo "Genome: $genome"
else
    echo "No genome"
fi

build_bowtie_index=false
extract_offtargets=false
create_issl_index=false
compile_crackling=true
genome_path="$SCRIPT_DIR/../genomes/$genome"
crackling_output_path="$genome_path/crackling"
genome_download_path="$genome_path/downloads"
crackling_config_path="$SCRIPT_DIR/../config/crackling"
crackling_build_path="$SCRIPT_DIR/../CracklingPlusPlus/build"

green="\e[1;32m"
end_colour="\e[0m]"

echo "Available CPUs:"
nproc
echo "Memory:"
free -h

mkdir -p $crackling_output_path

if $build_bowtie_index; then
    echo "${green}Build Bowtie2 Index${end_colour}"
    bowtie2-build --threads 2 $genome_download_path/$genome.fna $crackling_output_path/$genome
fi

if $extract_offtargets; then
    echo "${green}Extract Off Targets${end_colour}"
    $crackling_build_path/ExtractOfftargets/ExtractOfftargets $crackling_output_path/"$genome"_offtargets.txt $genome_download_path/$genome.fna
fi

if $create_issl_index; then
    echo "${green}Create ISSL Index${end_colour}"
    $crackling_build_path/ISSLCreateIndex/ISSLCreateIndex $crackling_output_path/"$genome"_offtargets.txt $crackling_config_path/slice-4-5.txt 20 $crackling_output_path/"$genome"_indexed.issl
fi

if $compile_crackling; then
    echo "${green}Creating Configuration File${end_colour}"

    cp $crackling_config_path/config.ini $crackling_output_path/config.ini
    sed -i "s|__GENOME_NAME__|$genome|g" $crackling_output_path/config.ini
    sed -i "s|__GENOME_FASTA__|$genome_download_path/$genome.fna|g" $crackling_output_path/config.ini
    sed -i "s|__ISSL_INDEX__|$crackling_output_path/${genome}_indexed.issl|g" $crackling_output_path/config.ini
    sed -i "s|__BOWTIE_INDEX__|$crackling_output_path/$genome|g" $crackling_output_path/config.ini
    sed -i "s|__OUTPUT_DIR__|$crackling_output_path/output|g" $crackling_output_path/config.ini
    sed -i "s|__MODEL__|$crackling_config_path/model.txt|g" $crackling_output_path/config.ini

    echo "${green}Running crackling++...${end_colour}"
    $crackling_build_path/CracklingPlusPlus $crackling_output_path/config.ini
fi

echo "${green}Finished Crackling pipeline${end_colour}"