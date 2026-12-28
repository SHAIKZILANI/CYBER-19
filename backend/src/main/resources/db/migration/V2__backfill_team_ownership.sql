INSERT INTO teams (name, created_at)
SELECT 'Default', CURRENT_TIMESTAMP(6)
WHERE NOT EXISTS (SELECT 1 FROM teams WHERE name = 'Default');

ALTER TABLE targets ADD COLUMN team_id BIGINT NULL;
ALTER TABLE scans ADD COLUMN team_id BIGINT NULL;
ALTER TABLE benchmark_runs ADD COLUMN team_id BIGINT NULL;

UPDATE targets
SET team_id = (SELECT id FROM teams WHERE name = 'Default')
WHERE team_id IS NULL;

UPDATE scans
SET team_id = COALESCE(
    (SELECT target.team_id FROM targets target WHERE target.id = scans.target_id),
    (SELECT id FROM teams WHERE name = 'Default'))
WHERE team_id IS NULL;

UPDATE benchmark_runs
SET team_id = COALESCE(
    (SELECT scan.team_id FROM scans scan WHERE scan.id = benchmark_runs.custom_scan_id),
    (SELECT target.team_id FROM targets target WHERE target.id = benchmark_runs.target_id),
    (SELECT id FROM teams WHERE name = 'Default'))
WHERE team_id IS NULL;

ALTER TABLE targets MODIFY COLUMN team_id BIGINT NOT NULL;
ALTER TABLE scans MODIFY COLUMN team_id BIGINT NOT NULL;
ALTER TABLE benchmark_runs MODIFY COLUMN team_id BIGINT NOT NULL;

ALTER TABLE targets
    ADD CONSTRAINT fk_targets_team FOREIGN KEY (team_id) REFERENCES teams (id);
ALTER TABLE scans
    ADD CONSTRAINT fk_scans_team FOREIGN KEY (team_id) REFERENCES teams (id);
ALTER TABLE benchmark_runs
    ADD CONSTRAINT fk_benchmark_runs_team FOREIGN KEY (team_id) REFERENCES teams (id);
