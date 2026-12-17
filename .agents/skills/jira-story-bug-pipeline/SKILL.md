---
name: jira-story-bug-pipeline
description: Convert BRDs and bug reports into Jira-ready CSV imports and cross-stack engineering tasks.
---

# Jira Story & Bug Pipeline (`Business/`)

1. Use `Business/templates/jira-import-template.csv` as the column schema:
   `Issue Type,Summary,Description,Priority,Story Points,Labels,Epic Link,Acceptance Criteria`.
2. Keep story points in Fibonacci (`1, 2, 3, 5, 8`).
3. Tag every item with platform labels (`api`, `web`, `mobile`, `db`, `devops`).
4. Link every implemented PR back to its story/bug ID in the PR description.
