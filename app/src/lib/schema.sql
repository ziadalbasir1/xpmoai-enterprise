-- ============================================
-- XPMO AI — Database Schema
-- Run once in Hostinger MySQL panel
-- ============================================

CREATE DATABASE IF NOT EXISTS xpmoai_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE xpmoai_db;

-- Users table (authentication)
CREATE TABLE IF NOT EXISTS users (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  email       VARCHAR(255) UNIQUE NOT NULL,
  name        VARCHAR(255) NOT NULL,
  password    VARCHAR(255) NOT NULL,
  role        ENUM('admin', 'client', 'viewer') DEFAULT 'viewer',
  company     VARCHAR(255),
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Portfolio snapshots (uploaded or live-captured data)
CREATE TABLE IF NOT EXISTS portfolio_snapshots (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT NOT NULL,
  name         VARCHAR(255) NOT NULL,
  source       ENUM('upload', 'live') DEFAULT 'upload',
  upload_date  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  data_date    DATE,
  file_name    VARCHAR(255),
  status       ENUM('processing', 'ready', 'error') DEFAULT 'processing',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Portfolio KPIs (one row per snapshot)
CREATE TABLE IF NOT EXISTS portfolio_kpis (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  snapshot_id  INT NOT NULL,
  bac          DECIMAL(18,2) DEFAULT 0,
  bcwp         DECIMAL(18,2) DEFAULT 0,
  bcws         DECIMAL(18,2) DEFAULT 0,
  acwp         DECIMAL(18,2) DEFAULT 0,
  eac          DECIMAL(18,2) DEFAULT 0,
  etc          DECIMAL(18,2) DEFAULT 0,
  vac          DECIMAL(18,2) DEFAULT 0,
  sv           DECIMAL(18,2) DEFAULT 0,
  cv           DECIMAL(18,2) DEFAULT 0,
  spi          DECIMAL(8,4)  DEFAULT 0,
  cpi          DECIMAL(8,4)  DEFAULT 0,
  total_projects   INT DEFAULT 0,
  total_activities INT DEFAULT 0,
  currency     VARCHAR(10)   DEFAULT 'SAR',
  FOREIGN KEY (snapshot_id) REFERENCES portfolio_snapshots(id) ON DELETE CASCADE
);

-- Projects table (one row per project per snapshot)
CREATE TABLE IF NOT EXISTS projects (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  snapshot_id     INT NOT NULL,
  project_id      VARCHAR(100),
  project_code    VARCHAR(100),
  project_name    VARCHAR(500) NOT NULL,
  eps_group       VARCHAR(255),
  status          ENUM('active', 'completed', 'on-hold', 'planned') DEFAULT 'active',
  start_date      DATE,
  finish_date     DATE,
  data_date       DATE,
  bac             DECIMAL(18,2) DEFAULT 0,
  bcwp            DECIMAL(18,2) DEFAULT 0,
  bcws            DECIMAL(18,2) DEFAULT 0,
  acwp            DECIMAL(18,2) DEFAULT 0,
  eac             DECIMAL(18,2) DEFAULT 0,
  spi             DECIMAL(8,4)  DEFAULT 0,
  cpi             DECIMAL(8,4)  DEFAULT 0,
  total_float     DECIMAL(10,2) DEFAULT 0,
  pct_complete    DECIMAL(5,2)  DEFAULT 0,
  rag_status      ENUM('green', 'amber', 'red') DEFAULT 'green',
  FOREIGN KEY (snapshot_id) REFERENCES portfolio_snapshots(id) ON DELETE CASCADE
);

-- S-Curve time-phased data
CREATE TABLE IF NOT EXISTS scurve_data (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  snapshot_id  INT NOT NULL,
  project_id   VARCHAR(100),
  period_date  DATE NOT NULL,
  bcws_period  DECIMAL(18,2) DEFAULT 0,
  bcwp_period  DECIMAL(18,2) DEFAULT 0,
  acwp_period  DECIMAL(18,2) DEFAULT 0,
  bcws_cum     DECIMAL(18,2) DEFAULT 0,
  bcwp_cum     DECIMAL(18,2) DEFAULT 0,
  acwp_cum     DECIMAL(18,2) DEFAULT 0,
  FOREIGN KEY (snapshot_id) REFERENCES portfolio_snapshots(id) ON DELETE CASCADE
);

-- Risk register
CREATE TABLE IF NOT EXISTS risks (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  snapshot_id   INT NOT NULL,
  project_id    VARCHAR(100),
  risk_id       VARCHAR(100),
  risk_title    VARCHAR(500) NOT NULL,
  category      VARCHAR(255),
  probability   ENUM('very-low','low','medium','high','very-high') DEFAULT 'medium',
  impact        ENUM('very-low','low','medium','high','very-high') DEFAULT 'medium',
  risk_score    DECIMAL(5,2) DEFAULT 0,
  status        ENUM('open','mitigated','closed','watch') DEFAULT 'open',
  owner         VARCHAR(255),
  response      TEXT,
  ai_insight    TEXT,
  FOREIGN KEY (snapshot_id) REFERENCES portfolio_snapshots(id) ON DELETE CASCADE
);

-- Per-login access log (one row per login; logout_at stamped on sign-out)
CREATE TABLE IF NOT EXISTS user_sessions (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  login_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  logout_at   DATETIME NULL,
  INDEX idx_user (user_id),
  INDEX idx_login (login_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- AI advisor conversation history
CREATE TABLE IF NOT EXISTS ai_conversations (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT NOT NULL,
  snapshot_id  INT,
  role         ENUM('user', 'assistant') NOT NULL,
  content      TEXT NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Insert default admin user (password: asadX%159 — change immediately)
-- Password hash for: asadX%159
INSERT IGNORE INTO users (email, name, password, role, company) VALUES (
  'REMOVED-EMAIL',
  'Engr. Ziad Al-Basir',
  '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TsY8BqMmfGqhP0gv6Dw1XbK2Rk2G',
  'admin',
  'ZALBASIREPPM PTY LTD'
);
