import argparse
import csv
import os
import shutil
import subprocess
import sys


def clean(v):
    if v in ["?", "-", "", None]:
        return "0"
    return v


def clean_num(v):
    if v in ["?", "-", "", None]:
        return "0"
    return v


def get_fasta_chrom_lengths(fasta_file):
    """
    Read chromosome/contig names and lengths directly from the FASTA file.

    Returns:
        dict[str, int]: chromosome name -> sequence length
    """
    chrom_lengths = {}

    current_chrom = None
    current_length = 0

    with open(fasta_file) as fin:
        for line in fin:
            line = line.strip()

            if not line:
                continue

            if line.startswith(">"):
                # Save previous chromosome
                if current_chrom is not None:
                    chrom_lengths[current_chrom] = current_length

                # Use only the first whitespace-delimited field
                current_chrom = line[1:].split()[0]
                current_length = 0

            else:
                current_length += len(line)

        # Save final chromosome
        if current_chrom is not None:
            chrom_lengths[current_chrom] = current_length

    return chrom_lengths


def create_bed(input_file, output_bed, reference_chrom_lengths):
    """
    Convert CracklingPlusPlus output into BED6+21 format.

    Only chromosomes that exist in the reference FASTA are accepted.
    """

    count = 0
    skipped = 0
    unknown_chromosomes = set()

    with open(input_file) as fin, open(output_bed, "w") as fout:
        reader = csv.DictReader(fin)

        for row in reader:

            if row["start"] in ["?", "-"] or row["header"] in ["?", "-"]:
                skipped += 1
                continue

            chrom = row["header"].split()[0]

            # Check that the chromosome exists in the reference
            if chrom not in reference_chrom_lengths:
                unknown_chromosomes.add(chrom)
                continue

            start = int(clean(row["start"])) - 1
            end = int(clean(row["end"]))

            # Validate coordinates
            if start < 0 or end <= start:
                skipped += 1
                continue

            if end > reference_chrom_lengths[chrom]:
                print(
                    f"WARNING: Feature extends beyond chromosome length: "
                    f"{chrom}:{start + 1}-{end}",
                    file=sys.stderr,
                )
                skipped += 1
                continue

            fields = [
                # BED6
                chrom,
                str(start),
                str(end),
                clean(row["seq"]),
                str(0),
                clean(row["strand"]),

                # CracklingPlusPlus fields
                clean(row["sgrnascorer2score"]),
                clean(row["isUnique"]),
                clean(row["passedG20"]),
                clean(row["passedTTTT"]),
                clean(row["passedATPercent"]),
                clean(row["passedSecondaryStructure"]),
                clean(row["ssL1"]),
                clean(row["ssStructure"]),
                clean_num(row["ssEnergy"]),
                clean(row["acceptedByMm10db"]),
                clean(row["acceptedBySgRnaScorer"]),
                clean(row["consensusCount"]),
                clean(row["passedBowtie"]),
                clean(row["passedOffTargetScore"]),
                clean(row["AT"]),
                clean(row["bowtieChr"]),
                clean(row["bowtieStart"]),
                clean(row["bowtieEnd"]),
                clean(row["mitOfftargetscore"]),
                clean(row["cfdOfftargetscore"]),
                clean(row["passedAvoidLeadingT"]),
            ]

            fout.write("\t".join(fields) + "\n")
            count += 1

    # Fail if Crackling contains chromosomes not present in the FASTA
    if unknown_chromosomes:
        print(
            "\nERROR: The Crackling output contains chromosomes that "
            "do not exist in the reference FASTA:",
            file=sys.stderr,
        )

        for chrom in sorted(unknown_chromosomes):
            print(f"  {chrom}", file=sys.stderr)

        print(
            "\nThis usually means the Crackling output and reference "
            "FASTA are from different genome assemblies.",
            file=sys.stderr,
        )

        raise ValueError(
            "Chromosome mismatch between Crackling output and FASTA"
        )

    return count, skipped


def sort_bed(input_bed, output_bed):
    """
    Sort BED by chromosome and start coordinate.
    """

    with open(output_bed, "w") as fout:
        subprocess.run(
            [
                "sort",
                "-k1,1",
                "-k2,2n",
                input_bed,
            ],
            stdout=fout,
            check=True,
        )


def create_chrom_sizes(chrom_sizes_file, chrom_lengths):
    """
    Write UCSC chrom.sizes format.
    """

    with open(chrom_sizes_file, "w") as fout:
        for chrom, length in chrom_lengths.items():
            fout.write(f"{chrom}\t{length}\n")


def create_bigbed(
    bed_file,
    output_bigbed,
    chrom_sizes_file,
    as_file,
):
    """
    Convert sorted BED6+21 into BigBed.
    """

    subprocess.run(
        [
            "bedToBigBed",
            f"-as={as_file}",
            "-type=bed6+21",
            bed_file,
            chrom_sizes_file,
            output_bigbed,
        ],
        check=True,
    )


def main():

    parser = argparse.ArgumentParser(
        description="Convert CracklingPlusPlus output to a BigBed file."
    )

    parser.add_argument(
        "--input",
        required=True,
        help="CracklingPlusPlus output file",
    )

    parser.add_argument(
        "--genome",
        required=True,
        help="Reference genome FASTA file",
    )

    parser.add_argument(
        "--schema",
        default="crackling_bigbed_schema.as",
        help=(
            "BigBed .as schema file "
            "(default: crackling_bigbed_schema.as)"
        ),
    )

    args = parser.parse_args()

    # ------------------------------------------------------------------
    # Check input files
    # ------------------------------------------------------------------

    if not os.path.isfile(args.input):
        print(
            f"ERROR: Crackling output not found: {args.input}",
            file=sys.stderr,
        )
        sys.exit(1)

    if not os.path.isfile(args.genome):
        print(
            f"ERROR: Reference FASTA not found: {args.genome}",
            file=sys.stderr,
        )
        sys.exit(1)

    if not os.path.isfile(args.schema):
        print(
            f"ERROR: BigBed schema not found: {args.schema}",
            file=sys.stderr,
        )
        sys.exit(1)

    # ------------------------------------------------------------------
    # Check bedToBigBed
    # ------------------------------------------------------------------

    try:
        subprocess.run(
            ["bedToBigBed", "-help"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    except FileNotFoundError:
        print(
            "ERROR: bedToBigBed was not found in PATH.",
            file=sys.stderr,
        )
        sys.exit(1)

    # ------------------------------------------------------------------
    # Determine genome name
    #
    # e.g.
    #   genomes/stony_coral.fna
    #       -> stony_coral
    #
    #   reference.fa
    #       -> reference
    # ------------------------------------------------------------------

    genome_name = os.path.splitext(
        os.path.basename(args.genome)
    )[0]

    # ------------------------------------------------------------------
    # Prepare directories
    # ------------------------------------------------------------------

    build_dir = "build"
    output_dir = "output"

    # Remove existing build directory completely
    if os.path.exists(build_dir):
        shutil.rmtree(build_dir)

    # Create fresh build directory
    os.makedirs(build_dir)

    # Create output directory if it doesn't exist
    os.makedirs(output_dir, exist_ok=True)

    # ------------------------------------------------------------------
    # Define output files
    # ------------------------------------------------------------------

    bed_file = os.path.join(
        build_dir,
        f"{genome_name}.bed",
    )

    sorted_bed_file = os.path.join(
        build_dir,
        f"{genome_name}.sorted.bed",
    )

    chrom_sizes_file = os.path.join(
        build_dir,
        f"{genome_name}.chrom.sizes",
    )

    output_bigbed = os.path.join(
        output_dir,
        f"{genome_name}.bb",
    )

    # ------------------------------------------------------------------
    # Read reference genome
    # ------------------------------------------------------------------

    print("Reading reference FASTA...")

    chrom_lengths = get_fasta_chrom_lengths(
        args.genome
    )

    print(
        f"  Found {len(chrom_lengths)} chromosomes/contigs"
    )

    # ------------------------------------------------------------------
    # Create BED
    # ------------------------------------------------------------------

    print("Creating BED...")

    count, skipped = create_bed(
        args.input,
        bed_file,
        chrom_lengths,
    )

    print(f"  {count} features written")

    if skipped:
        print(f"  {skipped} features skipped")

    # ------------------------------------------------------------------
    # Create chromosome sizes
    # ------------------------------------------------------------------

    print("Creating chromosome sizes...")

    create_chrom_sizes(
        chrom_sizes_file,
        chrom_lengths,
    )

    # ------------------------------------------------------------------
    # Sort BED
    # ------------------------------------------------------------------

    print("Sorting BED...")

    sort_bed(
        bed_file,
        sorted_bed_file,
    )

    # ------------------------------------------------------------------
    # Create BigBed
    # ------------------------------------------------------------------

    print("Creating BigBed...")

    create_bigbed(
        sorted_bed_file,
        output_bigbed,
        chrom_sizes_file,
        args.schema,
    )

    # ------------------------------------------------------------------
    # Done
    # ------------------------------------------------------------------

    print()
    print("Successfully created:")
    print(f"  {output_bigbed}")

    print()
    print("Build files:")
    print(f"  {bed_file}")
    print(f"  {sorted_bed_file}")
    print(f"  {chrom_sizes_file}")

if __name__ == "__main__":
    main()