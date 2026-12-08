-- Migration: Allow external team players to be enrolled in tournaments
-- Date: 2026-12-07

ALTER TABLE cst_tournament_team_players
    ADD COLUMN external_team_player_id INT NULL AFTER outside_player_id,
    ADD INDEX idx_tournament_team_players_external_player (external_team_player_id);
