import csv
import subprocess

def clean(v):
    if v in ["?", "-", "", None]:
        return "0"
    return v

def clean_num(v):
    if v in ["?", "-", "", None]:
        return "0"
    return v

def create_bed(file, output_bed):
    chrom_lengths = {}

    with open(file) as fin, open(output_bed, "w") as fout:
        reader = csv.DictReader(fin)

        for row in reader:
            if row["start"] in ["?", "-"] or row["header"] in ["?", "-"]:
                continue

            chrom = row["header"].split()[0]
            start = int(clean(row["start"])) - 1
            end = int(clean(row["end"]))

            fields = [
                chrom,
                str(start),
                str(end),
                clean(row["seq"]),
                str(0),
                clean(row["strand"]),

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

            chrom_lengths[chrom] = max(chrom_lengths.get(chrom, 0), end)

    return chrom_lengths

    

def sort_bed(file, output_bed_sorted):
    subprocess.run(
        f"sort -k1,1 -k2,2n {file} > {output_bed_sorted}",
        shell=True,
        check=True
    )

def create_bigbed(bed_file, output_bigbed, chrom_sizes_file, chrom_lengths, as_file):
    def create_chrom_sizes(chrom_sizes_file, chrom_lengths):
        with open(chrom_sizes_file, "w") as f:
            for k, v in chrom_lengths.items():
                f.write(f"{k}\t{v}\n")

    create_chrom_sizes(chrom_sizes_file, chrom_lengths)

    subprocess.run([
        "bedToBigBed",
        f"-as={as_file}",
        "-type=bed6+20",
        bed_file,
        chrom_sizes_file,
        output_bigbed
    ], check=True)

if __name__ == "__main__":
    file = "genomes/stony_coral/acropora_millepora-guides.txt.head10000"
    bed = "working/stony_coral/stony_coral.bed"
    bed_sorted = "working/stony_coral/stony_coral_sorted.bed"
    chrom_sizes_file = "working/stony_coral/stony_coral_chrom.sizes"
    bigbed = "working/stony_coral/stony_coral.bb"
    as_file = "crackling_bigbed_schema.as"

    chrom_lengths = create_bed(file, bed)
    sort_bed(bed, bed_sorted)
    create_bigbed(bed_sorted, bigbed, chrom_sizes_file, chrom_lengths, as_file)