-- Allow external team players to be included in team rosters.
-- Date: 2026-12-07

ALTER TABLE cst_team_players
    ADD COLUMN external_team_player_id INT NULL AFTER outside_player_id,
    ADD INDEX idx_team_players_external_team_player (external_team_player_id);
