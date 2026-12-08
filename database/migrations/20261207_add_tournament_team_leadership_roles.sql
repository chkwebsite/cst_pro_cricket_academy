-- Add tournament-team leadership role assignments.
-- Roles are stored independently from player_role so a player can be wicket-keeper and captain.

ALTER TABLE cst_tournament_team_players
    ADD COLUMN captain TINYINT(1) NOT NULL DEFAULT 0,
    ADD COLUMN vice_captain TINYINT(1) NOT NULL DEFAULT 0,
    ADD COLUMN wicket_keeper TINYINT(1) NOT NULL DEFAULT 0;
