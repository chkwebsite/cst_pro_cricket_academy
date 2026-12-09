-- Migration: Add branch_image column to cst_branch and cst_batches
-- Date: 2026-12-09

ALTER TABLE cst_branch
    ADD COLUMN branch_image VARCHAR(255) NULL DEFAULT NULL AFTER branch_code;

ALTER TABLE cst_batches
    ADD COLUMN branch_image VARCHAR(255) NULL DEFAULT NULL AFTER batch_code;
