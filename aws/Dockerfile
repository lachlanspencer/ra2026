FROM ubuntu:26.04

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    curl \
    cmake \
    libboost-all-dev \
    bowtie2 \
    vienna-rna \
    git \
    awscli \
    && rm -rf /var/lib/apt/lists/*

RUN mkdir working
WORKDIR /home/working
RUN git clone https://github.com/bmds-lab/CracklingPlusPlus.git ./CracklingPlusPlus

WORKDIR /home/working/CracklingPlusPlus
RUN mkdir build

WORKDIR /home/working/CracklingPlusPlus/build
RUN cmake ..
RUN make

WORKDIR /home
COPY run.sh run.sh
RUN chmod +x run.sh

CMD [ "/home/run.sh" ]