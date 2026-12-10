# qbeka/jev-job-search

jev-job-search · Agent decisions · 416 stars

## What it does

<!-- slop-ok: catalog text and README code are quoted verbatim from their sources -->

> Job-application agent where Jev makes every fixed-answer form decision and nothing is sent unapproved.

From the catalog entry in `data/entries.json`.

## Use case

A student or new graduate applies to software roles through a coding agent. Jev rates public postings and makes every fixed-answer form decision, and nothing is sent unapproved.

Decision shape: score.

Source: https://github.com/qbeka/jev-job-search/blob/main/README.md

## Screenshots

![A run applying to three jobs: one is sent after every value is read back, one waits for a code only you can type, one is left for you because it asks for a signature](https://raw.githubusercontent.com/qbeka/jev-job-search/main/docs/assets/demo.svg)

Source: https://github.com/qbeka/jev-job-search/blob/main/README.md

## Quickstart

From the README section "Quick start":

```
git clone https://github.com/qbeka/jev-job-search
cd jev-job-search
npm install
claude      # then type: /setup
/discover                                        find and rank jobs
/apply                                           fill, check and send the best ones
/apply https://jobs.ashbyhq.com/company/job-id   one posting you found yourself
```

Source: https://github.com/qbeka/jev-job-search/blob/main/README.md

## For coding agents

Finds and ranks jobs, then fills and sends the best applications after approval.

```text
/discover                                        find and rank jobs
/apply                                           fill, check and send the best ones
/apply https://jobs.ashbyhq.com/company/job-id   one posting you found yourself
```

Source: https://github.com/qbeka/jev-job-search/blob/main/README.md

## Links

- Repository: https://github.com/qbeka/jev-job-search
- Catalog entry: https://github.com/qbeka/jev-job-search
- Fetched: 2026-12-10

[Back to the showcase](README.md)
