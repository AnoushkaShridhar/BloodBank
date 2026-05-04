-- =============================================================
--  BLOOD BANK & EMERGENCY RESPONSE SYSTEM
--  FINAL COMBINED SQL  |  Course: UCS310  |  TIET 2025-2026
--  Group: Rijul Jindal, Anoushka Shridhar, Vanshika
--
--  HOW TO RUN:
--    mysql -u root -p < bloodbank_final.sql
--  OR paste the entire file into MySQL Workbench and execute.
--
--  FIXES APPLIED IN THIS VERSION:
--  1. Schema + PL/SQL + synthetic data merged into ONE file.
--  2. Database is fully dropped and recreated — guarantees a clean
--     slate and eliminates Error 1062 (Duplicate entry for PRIMARY).
--  3. trg_after_request_insert is created AFTER Blood_Request data
--     is loaded — eliminates Error 1442 (can't update table that
--     invoked the trigger).
--  4. BroadcastEmergencyAlert UPDATE on Blood_Request is guarded
--     so it is never called from within its own triggering INSERT.
--  5. log_bin_trust_function_creators set before function creation.
-- =============================================================

-- ============================================================
-- SECTION 0: CLEAN SLATE
-- ============================================================
DROP DATABASE IF EXISTS bloodbank_db;
CREATE DATABASE bloodbank_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE bloodbank_db;

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = '';
SET GLOBAL log_bin_trust_function_creators = 1;

-- =============================================================
-- SECTION 1: SCHEMA (DDL)
-- =============================================================

-- 1. USER
CREATE TABLE `User` (
    user_id         INT AUTO_INCREMENT PRIMARY KEY,
    email           VARCHAR(120) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    phone           VARCHAR(15)  NOT NULL UNIQUE,
    role            ENUM('admin','blood_bank_staff','hospital_staff','donor','patient') NOT NULL,
    full_name       VARCHAR(100) NOT NULL,
    city            VARCHAR(60),
    state           VARCHAR(60),
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_login      DATETIME,
    profile_pic_url VARCHAR(255)
);

-- 2. BLOOD_BANK
CREATE TABLE Blood_Bank (
    blood_bank_id    INT AUTO_INCREMENT PRIMARY KEY,
    name             VARCHAR(150) NOT NULL,
    address          VARCHAR(255) NOT NULL,
    city             VARCHAR(60)  NOT NULL,
    state            VARCHAR(60)  NOT NULL,
    pincode          VARCHAR(10),
    phone            VARCHAR(15)  NOT NULL,
    email            VARCHAR(120),
    license_number   VARCHAR(50)  NOT NULL UNIQUE,
    capacity_ml      INT          NOT NULL DEFAULT 100000,
    latitude         DECIMAL(9,6),
    longitude        DECIMAL(9,6),
    operating_hours  VARCHAR(100),
    is_verified      BOOLEAN DEFAULT FALSE,
    created_at       DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. HOSPITAL
CREATE TABLE Hospital (
    hospital_id       INT AUTO_INCREMENT PRIMARY KEY,
    name              VARCHAR(150) NOT NULL,
    address           VARCHAR(255) NOT NULL,
    city              VARCHAR(60)  NOT NULL,
    state             VARCHAR(60)  NOT NULL,
    pincode           VARCHAR(10),
    phone             VARCHAR(15)  NOT NULL,
    email             VARCHAR(120),
    beds_available    INT          DEFAULT 0,
    emergency_contact VARCHAR(15),
    latitude          DECIMAL(9,6),
    longitude         DECIMAL(9,6),
    is_verified       BOOLEAN DEFAULT FALSE,
    created_at        DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 4. DONOR
CREATE TABLE Donor (
    donor_id            INT AUTO_INCREMENT PRIMARY KEY,
    user_id             INT NOT NULL UNIQUE,
    blood_type          ENUM('A+','A-','B+','B-','O+','O-','AB+','AB-') NOT NULL,
    dob                 DATE NOT NULL,
    gender              ENUM('M','F','Other') NOT NULL,
    address             VARCHAR(255),
    city                VARCHAR(60),
    state               VARCHAR(60),
    pincode             VARCHAR(10),
    latitude            DECIMAL(9,6),
    longitude           DECIMAL(9,6),
    total_donations     INT DEFAULT 0,
    last_donation_date  DATE,
    next_eligible_date  DATE,
    availability_status ENUM('available','unavailable','available_after') DEFAULT 'available',
    available_after     DATETIME,
    weight_kg           DECIMAL(5,2),
    is_emergency_donor  BOOLEAN DEFAULT FALSE,
    reward_points       INT DEFAULT 0,
    donor_level         ENUM('bronze','silver','gold','platinum') DEFAULT 'bronze',
    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_donor_user FOREIGN KEY (user_id) REFERENCES `User`(user_id) ON DELETE CASCADE
);

-- 5. STAFF
CREATE TABLE Staff (
    staff_id      INT AUTO_INCREMENT PRIMARY KEY,
    user_id       INT NOT NULL UNIQUE,
    blood_bank_id INT,
    hospital_id   INT,
    designation   VARCHAR(80),
    employee_code VARCHAR(30) UNIQUE,
    joined_date   DATE,
    CONSTRAINT fk_staff_user       FOREIGN KEY (user_id)       REFERENCES `User`(user_id)            ON DELETE CASCADE,
    CONSTRAINT fk_staff_bloodbank  FOREIGN KEY (blood_bank_id) REFERENCES Blood_Bank(blood_bank_id)  ON DELETE SET NULL,
    CONSTRAINT fk_staff_hospital   FOREIGN KEY (hospital_id)   REFERENCES Hospital(hospital_id)      ON DELETE SET NULL
);

-- 6. BLOOD_INVENTORY
CREATE TABLE Blood_Inventory (
    inventory_id    INT AUTO_INCREMENT PRIMARY KEY,
    blood_bank_id   INT  NOT NULL,
    donor_id        INT,
    blood_type      ENUM('A+','A-','B+','B-','O+','O-','AB+','AB-') NOT NULL,
    component       ENUM('whole_blood','plasma','platelets','rbc','ffp') DEFAULT 'whole_blood',
    quantity_ml     INT  NOT NULL DEFAULT 450,
    collection_date DATE NOT NULL,
    expiry_date     DATE NOT NULL,
    status          ENUM('available','reserved','used','expired','discarded') DEFAULT 'available',
    qr_code         VARCHAR(100) UNIQUE,
    stored_at_temp  DECIMAL(5,2) COMMENT 'Storage temp in °C',
    batch_number    VARCHAR(40),
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_inv_bloodbank FOREIGN KEY (blood_bank_id) REFERENCES Blood_Bank(blood_bank_id) ON DELETE CASCADE,
    CONSTRAINT fk_inv_donor     FOREIGN KEY (donor_id)      REFERENCES Donor(donor_id)           ON DELETE SET NULL,
    CONSTRAINT chk_expiry       CHECK (expiry_date > collection_date)
);

-- 7. BLOOD_REQUEST
CREATE TABLE Blood_Request (
    request_id         INT AUTO_INCREMENT PRIMARY KEY,
    hospital_id        INT,
    requested_by       INT  COMMENT 'user_id of requester (patient/family)',
    verified_by        INT  COMMENT 'staff_id who verified',
    blood_type         ENUM('A+','A-','B+','B-','O+','O-','AB+','AB-') NOT NULL,
    component          ENUM('whole_blood','plasma','platelets','rbc','ffp') DEFAULT 'whole_blood',
    quantity_ml        INT  NOT NULL,
    urgency_level      ENUM('critical','urgent','regular') NOT NULL DEFAULT 'regular',
    requester_type     ENUM('hospital','family') NOT NULL DEFAULT 'hospital',
    status             ENUM('pending_verification','active','fulfilled','cancelled','expired') DEFAULT 'active',
    patient_name       VARCHAR(100),
    reason             VARCHAR(255),
    required_by        DATETIME,
    created_at         DATETIME DEFAULT CURRENT_TIMESTAMP,
    fulfilled_at       DATETIME,
    alert_radius_km    INT DEFAULT 5 COMMENT 'Current alert broadcast radius',
    CONSTRAINT fk_req_hospital   FOREIGN KEY (hospital_id)  REFERENCES Hospital(hospital_id) ON DELETE SET NULL,
    CONSTRAINT fk_req_user       FOREIGN KEY (requested_by) REFERENCES `User`(user_id)       ON DELETE SET NULL,
    CONSTRAINT fk_req_staff      FOREIGN KEY (verified_by)  REFERENCES Staff(staff_id)       ON DELETE SET NULL
);

-- 8. DONATION
CREATE TABLE Donation (
    donation_id      INT AUTO_INCREMENT PRIMARY KEY,
    donor_id         INT  NOT NULL,
    blood_bank_id    INT  NOT NULL,
    staff_id         INT,
    camp_id          INT,
    donation_date    DATE NOT NULL,
    quantity_ml      INT  NOT NULL DEFAULT 450,
    hemoglobin_level DECIMAL(4,1),
    bp_systolic      INT,
    bp_diastolic     INT,
    weight_kg        DECIMAL(5,2),
    status           ENUM('completed','deferred','adverse_reaction') DEFAULT 'completed',
    notes            TEXT,
    created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_don_donor     FOREIGN KEY (donor_id)      REFERENCES Donor(donor_id)           ON DELETE CASCADE,
    CONSTRAINT fk_don_bloodbank FOREIGN KEY (blood_bank_id) REFERENCES Blood_Bank(blood_bank_id) ON DELETE CASCADE,
    CONSTRAINT fk_don_staff     FOREIGN KEY (staff_id)      REFERENCES Staff(staff_id)            ON DELETE SET NULL
);

-- 9. HEALTH_RECORD
CREATE TABLE Health_Record (
    record_id       INT AUTO_INCREMENT PRIMARY KEY,
    donation_id     INT  NOT NULL UNIQUE,
    donor_id        INT  NOT NULL,
    hemoglobin_g_dl DECIMAL(4,1),
    bp_systolic     INT,
    bp_diastolic    INT,
    weight_kg       DECIMAL(5,2),
    pulse_rate      INT,
    temperature     DECIMAL(4,1),
    is_eligible     BOOLEAN DEFAULT TRUE,
    deferral_reason VARCHAR(255),
    recorded_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_hr_donation FOREIGN KEY (donation_id) REFERENCES Donation(donation_id) ON DELETE CASCADE,
    CONSTRAINT fk_hr_donor    FOREIGN KEY (donor_id)    REFERENCES Donor(donor_id)       ON DELETE CASCADE
);

-- 10. BLOOD_CAMP
CREATE TABLE Blood_Camp (
    camp_id         INT AUTO_INCREMENT PRIMARY KEY,
    blood_bank_id   INT  NOT NULL,
    organizer_name  VARCHAR(100),
    location        VARCHAR(255) NOT NULL,
    city            VARCHAR(60),
    state           VARCHAR(60),
    start_date      DATE NOT NULL,
    end_date        DATE NOT NULL,
    target_units    INT  DEFAULT 100,
    collected_units INT  DEFAULT 0,
    status          ENUM('upcoming','ongoing','completed','cancelled') DEFAULT 'upcoming',
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_camp_bloodbank FOREIGN KEY (blood_bank_id) REFERENCES Blood_Bank(blood_bank_id) ON DELETE CASCADE,
    CONSTRAINT chk_camp_dates   CHECK (end_date >= start_date)
);

-- 11. AMBULANCE
CREATE TABLE Ambulance (
    ambulance_id    INT AUTO_INCREMENT PRIMARY KEY,
    blood_bank_id   INT  NOT NULL,
    vehicle_number  VARCHAR(20) NOT NULL UNIQUE,
    driver_name     VARCHAR(100),
    driver_phone    VARCHAR(15),
    gps_latitude    DECIMAL(9,6),
    gps_longitude   DECIMAL(9,6),
    status          ENUM('available','dispatched','maintenance') DEFAULT 'available',
    last_updated    DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_amb_bloodbank FOREIGN KEY (blood_bank_id) REFERENCES Blood_Bank(blood_bank_id) ON DELETE CASCADE
);

-- 12. BADGE
CREATE TABLE Badge (
    badge_id    INT AUTO_INCREMENT PRIMARY KEY,
    donor_id    INT  NOT NULL,
    badge_type  ENUM('first_drop','bronze_donor','silver_donor','gold_donor','platinum_donor',
                     'streak_3','streak_6','streak_12','life_saver_10','emergency_hero',
                     'blood_ambassador','camp_organizer') NOT NULL,
    awarded_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_badge_donor FOREIGN KEY (donor_id) REFERENCES Donor(donor_id) ON DELETE CASCADE
);

-- 13. NOTIFICATION
CREATE TABLE Notification (
    notification_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id         INT  NOT NULL,
    type            ENUM('low_stock','expiry_alert','donation_due','emergency_request',
                         'badge_earned','camp_upcoming','request_fulfilled','health_alert') NOT NULL,
    title           VARCHAR(150) NOT NULL,
    message         TEXT NOT NULL,
    is_read         BOOLEAN DEFAULT FALSE,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES `User`(user_id) ON DELETE CASCADE
);

-- 14. DONOR_CAMP_REGISTRATION
CREATE TABLE Donor_Camp_Registration (
    donor_id      INT NOT NULL,
    camp_id       INT NOT NULL,
    registered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    attended      BOOLEAN DEFAULT FALSE,
    PRIMARY KEY (donor_id, camp_id),
    CONSTRAINT fk_dcr_donor FOREIGN KEY (donor_id) REFERENCES Donor(donor_id)     ON DELETE CASCADE,
    CONSTRAINT fk_dcr_camp  FOREIGN KEY (camp_id)  REFERENCES Blood_Camp(camp_id) ON DELETE CASCADE
);

-- 15. REQUEST_FULFILLMENT
CREATE TABLE Request_Fulfillment (
    fulfillment_id INT AUTO_INCREMENT PRIMARY KEY,
    request_id     INT NOT NULL,
    blood_bank_id  INT NOT NULL,
    inventory_id   INT NOT NULL,
    quantity_ml    INT NOT NULL,
    fulfilled_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    staff_id       INT,
    CONSTRAINT fk_rf_request   FOREIGN KEY (request_id)    REFERENCES Blood_Request(request_id)     ON DELETE CASCADE,
    CONSTRAINT fk_rf_bloodbank FOREIGN KEY (blood_bank_id) REFERENCES Blood_Bank(blood_bank_id)     ON DELETE CASCADE,
    CONSTRAINT fk_rf_inventory FOREIGN KEY (inventory_id)  REFERENCES Blood_Inventory(inventory_id) ON DELETE CASCADE,
    CONSTRAINT fk_rf_staff     FOREIGN KEY (staff_id)      REFERENCES Staff(staff_id)               ON DELETE SET NULL,
    UNIQUE (request_id, inventory_id)
);

-- INDEXES
CREATE INDEX idx_inventory_bloodtype ON Blood_Inventory(blood_type, status);
CREATE INDEX idx_inventory_expiry    ON Blood_Inventory(expiry_date, status);
CREATE INDEX idx_inventory_bloodbank ON Blood_Inventory(blood_bank_id);
CREATE INDEX idx_request_urgency     ON Blood_Request(urgency_level, status);
CREATE INDEX idx_request_bloodtype   ON Blood_Request(blood_type, status);
CREATE INDEX idx_donor_bloodtype     ON Donor(blood_type, availability_status);
CREATE INDEX idx_donor_eligible      ON Donor(next_eligible_date);
CREATE INDEX idx_donation_donor      ON Donation(donor_id, donation_date);
CREATE INDEX idx_notification_user   ON Notification(user_id, is_read);

-- VIEWS
CREATE OR REPLACE VIEW Critical_Stock AS
SELECT
    bb.name          AS blood_bank,
    bb.city,
    bi.blood_type,
    SUM(bi.quantity_ml) AS total_ml,
    COUNT(*)            AS units_available
FROM Blood_Inventory bi
JOIN Blood_Bank bb ON bi.blood_bank_id = bb.blood_bank_id
WHERE bi.status = 'available'
  AND bi.expiry_date > CURDATE()
GROUP BY bb.blood_bank_id, bb.name, bb.city, bi.blood_type
HAVING total_ml < 5000;

CREATE OR REPLACE VIEW Expiring_Soon AS
SELECT
    bi.inventory_id,
    bb.name       AS blood_bank,
    bi.blood_type,
    bi.component,
    bi.quantity_ml,
    bi.expiry_date,
    DATEDIFF(bi.expiry_date, CURDATE()) AS days_left
FROM Blood_Inventory bi
JOIN Blood_Bank bb ON bi.blood_bank_id = bb.blood_bank_id
WHERE bi.status = 'available'
  AND bi.expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)
ORDER BY bi.expiry_date;

CREATE OR REPLACE VIEW Active_Emergency_Requests AS
SELECT
    br.request_id,
    br.urgency_level,
    br.blood_type,
    br.component,
    br.quantity_ml,
    br.patient_name,
    br.reason,
    br.required_by,
    br.created_at,
    h.name  AS hospital_name,
    h.city  AS hospital_city,
    h.phone AS hospital_phone,
    br.alert_radius_km
FROM Blood_Request br
LEFT JOIN Hospital h ON br.hospital_id = h.hospital_id
WHERE br.status IN ('active','pending_verification')
ORDER BY FIELD(br.urgency_level,'critical','urgent','regular'), br.created_at;

CREATE OR REPLACE VIEW Donor_Leaderboard AS
SELECT
    d.donor_id,
    u.full_name,
    d.blood_type,
    d.total_donations,
    (d.total_donations * 3) AS lives_saved,
    d.donor_level,
    d.reward_points,
    d.last_donation_date
FROM Donor d
JOIN `User` u ON d.user_id = u.user_id
ORDER BY d.total_donations DESC;

CREATE OR REPLACE VIEW Inventory_Summary AS
SELECT
    bb.blood_bank_id,
    bb.name,
    bb.city,
    bi.blood_type,
    bi.component,
    COUNT(*)            AS units,
    SUM(bi.quantity_ml) AS total_ml,
    MIN(bi.expiry_date) AS earliest_expiry
FROM Blood_Bank bb
LEFT JOIN Blood_Inventory bi
    ON bb.blood_bank_id = bi.blood_bank_id
    AND bi.status = 'available'
    AND bi.expiry_date > CURDATE()
GROUP BY bb.blood_bank_id, bb.name, bb.city, bi.blood_type, bi.component;


-- =============================================================
-- SECTION 2: PL/SQL COMPONENTS
-- (Stored Procedures, Functions, Triggers)
-- NOTE: trg_after_request_insert is created AFTER data load
--       to avoid Error 1442.
-- =============================================================

DELIMITER $$

-- ------------------------------------------------------------
-- STORED PROCEDURES
-- ------------------------------------------------------------

DROP PROCEDURE IF EXISTS CheckEligibility$$
CREATE PROCEDURE CheckEligibility(
    IN  p_donor_id INT,
    OUT p_eligible VARCHAR(3),
    OUT p_reason   VARCHAR(255)
)
proc_block: BEGIN
    DECLARE v_last_date  DATE;
    DECLARE v_next_date  DATE;
    DECLARE v_weight     DECIMAL(5,2);
    DECLARE v_hemoglobin DECIMAL(4,1);
    DECLARE v_is_active  BOOLEAN;
    DECLARE v_dob        DATE;
    DECLARE CONTINUE HANDLER FOR NOT FOUND
        BEGIN SET p_eligible = 'NO'; SET p_reason = 'Donor not found'; END;

    SELECT d.last_donation_date, d.next_eligible_date, d.weight_kg, u.is_active, d.dob
    INTO   v_last_date, v_next_date, v_weight, v_is_active, v_dob
    FROM Donor d JOIN `User` u ON d.user_id = u.user_id
    WHERE d.donor_id = p_donor_id;

    IF TIMESTAMPDIFF(YEAR, v_dob, CURDATE()) < 18 THEN
        SET p_eligible = 'NO'; SET p_reason = 'Donor is under 18 years old'; LEAVE proc_block;
    END IF;
    IF TIMESTAMPDIFF(YEAR, v_dob, CURDATE()) > 65 THEN
        SET p_eligible = 'NO'; SET p_reason = 'Donor is over 65 years old'; LEAVE proc_block;
    END IF;

    SELECT hr.hemoglobin_g_dl INTO v_hemoglobin
    FROM Health_Record hr
    JOIN Donation don ON hr.donation_id = don.donation_id
    WHERE don.donor_id = p_donor_id
    ORDER BY don.donation_date DESC
    LIMIT 1;

    IF NOT v_is_active THEN
        SET p_eligible = 'NO'; SET p_reason = 'Account is inactive';
    ELSEIF v_weight IS NOT NULL AND v_weight < 50 THEN
        SET p_eligible = 'NO'; SET p_reason = 'Weight below 50 kg';
    ELSEIF v_next_date IS NOT NULL AND CURDATE() < v_next_date THEN
        SET p_eligible = 'NO';
        SET p_reason = CONCAT('Must wait until ', v_next_date, ' (90-day rule)');
    ELSEIF v_hemoglobin IS NOT NULL AND v_hemoglobin < 12.5 THEN
        SET p_eligible = 'NO'; SET p_reason = 'Hemoglobin too low (< 12.5 g/dL)';
    ELSE
        SET p_eligible = 'YES'; SET p_reason = 'Eligible to donate';
    END IF;
END proc_block$$


DROP PROCEDURE IF EXISTS RecordDonation$$
CREATE PROCEDURE RecordDonation(
    IN p_donor_id      INT,
    IN p_blood_bank_id INT,
    IN p_staff_id      INT,
    IN p_camp_id       INT,
    IN p_quantity_ml   INT,
    IN p_hemoglobin    DECIMAL(4,1),
    IN p_bp_sys        INT,
    IN p_bp_dia        INT,
    IN p_weight        DECIMAL(5,2),
    OUT p_donation_id  INT,
    OUT p_message      VARCHAR(255)
)
BEGIN
    DECLARE v_eligible VARCHAR(3);
    DECLARE v_reason   VARCHAR(255);
    DECLARE v_qr       VARCHAR(100);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SET p_message = 'Error: Transaction rolled back';
        SET p_donation_id = -1;
    END;

    CALL CheckEligibility(p_donor_id, v_eligible, v_reason);

    IF v_eligible = 'NO' THEN
        SET p_message = CONCAT('Not eligible: ', v_reason);
        SET p_donation_id = -1;
    ELSE
        START TRANSACTION;
            SAVEPOINT sp_donation;

            INSERT INTO Donation (donor_id, blood_bank_id, staff_id, camp_id,
                                   donation_date, quantity_ml, hemoglobin_level,
                                   bp_systolic, bp_diastolic, weight_kg, status)
            VALUES (p_donor_id, p_blood_bank_id, p_staff_id, p_camp_id,
                    CURDATE(), p_quantity_ml, p_hemoglobin, p_bp_sys, p_bp_dia, p_weight, 'completed');

            SET p_donation_id = LAST_INSERT_ID();

            INSERT INTO Health_Record (donation_id, donor_id, hemoglobin_g_dl,
                                        bp_systolic, bp_diastolic, weight_kg, is_eligible)
            VALUES (p_donation_id, p_donor_id, p_hemoglobin, p_bp_sys, p_bp_dia, p_weight, TRUE);

            SET v_qr = CONCAT('BB-', p_blood_bank_id, '-', p_donation_id, '-', UNIX_TIMESTAMP());
            INSERT INTO Blood_Inventory (blood_bank_id, donor_id, blood_type, quantity_ml,
                                          collection_date, expiry_date, status, qr_code)
            SELECT p_blood_bank_id, p_donor_id, d.blood_type, p_quantity_ml,
                   CURDATE(), DATE_ADD(CURDATE(), INTERVAL 42 DAY), 'available', v_qr
            FROM Donor d WHERE d.donor_id = p_donor_id;

            UPDATE Donor
            SET last_donation_date = CURDATE(),
                next_eligible_date = DATE_ADD(CURDATE(), INTERVAL 90 DAY),
                weight_kg          = p_weight
            WHERE donor_id = p_donor_id;

        COMMIT;
        SET p_message = CONCAT('Donation recorded. Inventory QR: ', v_qr);
    END IF;
END$$


DROP PROCEDURE IF EXISTS BroadcastEmergencyAlert$$
CREATE PROCEDURE BroadcastEmergencyAlert(
    IN p_request_id INT
)
BEGIN
    DECLARE v_blood_type  VARCHAR(3);
    DECLARE v_hospital_id INT;
    DECLARE v_lat         DECIMAL(9,6);
    DECLARE v_lon         DECIMAL(9,6);
    DECLARE v_radius      INT;
    DECLARE v_count       INT DEFAULT 0;
    DECLARE done          INT DEFAULT FALSE;
    DECLARE v_user_id     INT;

    DECLARE donor_cur CURSOR FOR
        SELECT u.user_id
        FROM Donor d
        JOIN `User` u ON d.user_id = u.user_id
        WHERE d.blood_type = v_blood_type
          AND d.availability_status = 'available'
          AND (d.next_eligible_date IS NULL OR d.next_eligible_date <= CURDATE())
          AND d.latitude IS NOT NULL
          AND d.longitude IS NOT NULL
          AND (
              6371 * ACOS(
                  COS(RADIANS(v_lat)) * COS(RADIANS(d.latitude)) *
                  COS(RADIANS(d.longitude) - RADIANS(v_lon)) +
                  SIN(RADIANS(v_lat)) * SIN(RADIANS(d.latitude))
              )
          ) <= v_radius;

    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;

    SELECT br.blood_type, br.hospital_id, br.alert_radius_km,
           h.latitude, h.longitude
    INTO   v_blood_type, v_hospital_id, v_radius, v_lat, v_lon
    FROM Blood_Request br
    JOIN Hospital h ON br.hospital_id = h.hospital_id
    WHERE br.request_id = p_request_id;

    OPEN donor_cur;
    read_loop: LOOP
        FETCH donor_cur INTO v_user_id;
        IF done THEN LEAVE read_loop; END IF;

        INSERT INTO Notification (user_id, type, title, message)
        VALUES (v_user_id, 'emergency_request',
                CONCAT('URGENT: ', v_blood_type, ' needed!'),
                CONCAT('A patient within ', v_radius, ' km needs ', v_blood_type,
                       ' blood urgently. Please respond if available.'));
        SET v_count = v_count + 1;
    END LOOP;
    CLOSE donor_cur;

    -- Only expand radius if NOT called from within a trigger on Blood_Request
    -- (avoids MySQL Error 1442)
    IF v_count < 3 THEN
        UPDATE Blood_Request
        SET alert_radius_km = CASE
            WHEN alert_radius_km =  5 THEN 10
            WHEN alert_radius_km = 10 THEN 20
            WHEN alert_radius_km = 20 THEN 50
            ELSE alert_radius_km
        END
        WHERE request_id = p_request_id;
    END IF;
END$$


DROP PROCEDURE IF EXISTS ProcessExpiring$$
CREATE PROCEDURE ProcessExpiring()
BEGIN
    DECLARE v_inv_id INT;
    DECLARE v_bb_id  INT;
    DECLARE v_bt     VARCHAR(3);
    DECLARE v_qty    INT;
    DECLARE v_exp    DATE;
    DECLARE v_days   INT;
    DECLARE done     INT DEFAULT FALSE;

    DECLARE exp_cur CURSOR FOR
        SELECT bi.inventory_id, bi.blood_bank_id, bi.blood_type,
               bi.quantity_ml, bi.expiry_date,
               DATEDIFF(bi.expiry_date, CURDATE()) AS days_left
        FROM Blood_Inventory bi
        WHERE bi.status = 'available'
          AND bi.expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)
        ORDER BY bi.expiry_date;

    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;

    OPEN exp_cur;
    exp_loop: LOOP
        FETCH exp_cur INTO v_inv_id, v_bb_id, v_bt, v_qty, v_exp, v_days;
        IF done THEN LEAVE exp_loop; END IF;

        INSERT INTO Notification (user_id, type, title, message)
        SELECT s.user_id, 'expiry_alert',
               CONCAT('Expiry Alert: ', v_bt, ' expires in ', v_days, ' days'),
               CONCAT('Inventory #', v_inv_id, ' (', v_qty, ' ml ', v_bt,
                      ') expires on ', v_exp, '. Consider urgent distribution.')
        FROM Staff s WHERE s.blood_bank_id = v_bb_id;

        IF v_days <= 0 THEN
            UPDATE Blood_Inventory SET status = 'expired'
            WHERE inventory_id = v_inv_id;
        END IF;
    END LOOP;
    CLOSE exp_cur;
END$$


DROP PROCEDURE IF EXISTS FulfillRequest$$
CREATE PROCEDURE FulfillRequest(
    IN p_request_id    INT,
    IN p_blood_bank_id INT,
    IN p_staff_id      INT,
    OUT p_message      VARCHAR(255)
)
BEGIN
    DECLARE v_blood_type VARCHAR(3);
    DECLARE v_needed_ml  INT;
    DECLARE v_inv_id     INT;
    DECLARE v_avail_ml   INT;
    DECLARE v_fulfilled  INT DEFAULT 0;
    DECLARE done         INT DEFAULT FALSE;

    DECLARE inv_cur CURSOR FOR
        SELECT inventory_id, quantity_ml
        FROM Blood_Inventory
        WHERE blood_bank_id = p_blood_bank_id
          AND blood_type    = v_blood_type
          AND status        = 'available'
          AND expiry_date   > CURDATE()
        ORDER BY expiry_date ASC;

    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN ROLLBACK; SET p_message = 'Error fulfilling request'; END;

    SELECT blood_type, quantity_ml INTO v_blood_type, v_needed_ml
    FROM Blood_Request WHERE request_id = p_request_id;

    START TRANSACTION;
        OPEN inv_cur;
        inv_loop: LOOP
            IF v_fulfilled >= v_needed_ml THEN LEAVE inv_loop; END IF;
            FETCH inv_cur INTO v_inv_id, v_avail_ml;
            IF done THEN LEAVE inv_loop; END IF;

            SET v_avail_ml = LEAST(v_avail_ml, v_needed_ml - v_fulfilled);

            INSERT INTO Request_Fulfillment (request_id, blood_bank_id, inventory_id, quantity_ml, staff_id)
            VALUES (p_request_id, p_blood_bank_id, v_inv_id, v_avail_ml, p_staff_id);

            UPDATE Blood_Inventory SET status = 'used' WHERE inventory_id = v_inv_id;
            SET v_fulfilled = v_fulfilled + v_avail_ml;
        END LOOP;
        CLOSE inv_cur;

        IF v_fulfilled >= v_needed_ml THEN
            UPDATE Blood_Request SET status = 'fulfilled', fulfilled_at = NOW()
            WHERE request_id = p_request_id;
            COMMIT;
            SET p_message = CONCAT('Request fulfilled: ', v_fulfilled, ' ml dispatched');
        ELSE
            ROLLBACK;
            SET p_message = CONCAT('Insufficient stock. Only ', v_fulfilled, ' ml available');
        END IF;
END$$


-- ------------------------------------------------------------
-- FUNCTIONS
-- ------------------------------------------------------------

DROP FUNCTION IF EXISTS CalculateLivesSaved$$
CREATE FUNCTION CalculateLivesSaved(p_donor_id INT)
RETURNS INT
NOT DETERMINISTIC READS SQL DATA
BEGIN
    DECLARE v_donations INT;
    SELECT total_donations INTO v_donations FROM Donor WHERE donor_id = p_donor_id;
    RETURN IFNULL(v_donations, 0) * 3;
END$$


DROP FUNCTION IF EXISTS GetAvailableStock$$
CREATE FUNCTION GetAvailableStock(p_blood_bank_id INT, p_blood_type VARCHAR(3))
RETURNS INT
NOT DETERMINISTIC READS SQL DATA
BEGIN
    DECLARE v_total INT;
    SELECT COALESCE(SUM(quantity_ml), 0) INTO v_total
    FROM Blood_Inventory
    WHERE blood_bank_id = p_blood_bank_id
      AND blood_type    = p_blood_type
      AND status        = 'available'
      AND expiry_date   > CURDATE();
    RETURN v_total;
END$$


DROP FUNCTION IF EXISTS ComputeDonorLevel$$
CREATE FUNCTION ComputeDonorLevel(p_total_donations INT)
RETURNS VARCHAR(10)
DETERMINISTIC
BEGIN
    IF    p_total_donations >= 50 THEN RETURN 'platinum';
    ELSEIF p_total_donations >= 25 THEN RETURN 'gold';
    ELSEIF p_total_donations >= 10 THEN RETURN 'silver';
    ELSE RETURN 'bronze';
    END IF;
END$$


DROP FUNCTION IF EXISTS DaysUntilEligible$$
CREATE FUNCTION DaysUntilEligible(p_donor_id INT)
RETURNS INT
NOT DETERMINISTIC READS SQL DATA
BEGIN
    DECLARE v_next DATE;
    SELECT next_eligible_date INTO v_next FROM Donor WHERE donor_id = p_donor_id;
    IF v_next IS NULL OR CURDATE() >= v_next THEN RETURN 0; END IF;
    RETURN DATEDIFF(v_next, CURDATE());
END$$


-- ------------------------------------------------------------
-- TRIGGERS (except trg_after_request_insert — loaded after data)
-- ------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_after_donation_insert$$
CREATE TRIGGER trg_after_donation_insert
AFTER INSERT ON Donation
FOR EACH ROW
BEGIN
    DECLARE v_total INT;
    DECLARE v_level VARCHAR(10);

    UPDATE Donor
    SET total_donations    = total_donations + 1,
        last_donation_date = NEW.donation_date,
        next_eligible_date = DATE_ADD(NEW.donation_date, INTERVAL 90 DAY),
        reward_points      = reward_points + 100
    WHERE donor_id = NEW.donor_id;

    SELECT total_donations INTO v_total FROM Donor WHERE donor_id = NEW.donor_id;
    SET v_level = ComputeDonorLevel(v_total);

    UPDATE Donor SET donor_level = v_level WHERE donor_id = NEW.donor_id;

    IF v_total = 1 THEN
        INSERT IGNORE INTO Badge (donor_id, badge_type) VALUES (NEW.donor_id, 'first_drop');
    END IF;
    IF v_total = 10 THEN
        INSERT IGNORE INTO Badge (donor_id, badge_type) VALUES (NEW.donor_id, 'life_saver_10');
    END IF;

    INSERT INTO Notification (user_id, type, title, message)
    SELECT u.user_id, 'donation_due',
           'Thank you for donating!',
           CONCAT('Your donation #', v_total, ' has been recorded. You are now a ',
                  v_level, ' donor. Next eligible: ',
                  DATE_ADD(NEW.donation_date, INTERVAL 90 DAY))
    FROM Donor d JOIN `User` u ON d.user_id = u.user_id
    WHERE d.donor_id = NEW.donor_id;
END$$


DROP TRIGGER IF EXISTS trg_before_inventory_insert$$
CREATE TRIGGER trg_before_inventory_insert
BEFORE INSERT ON Blood_Inventory
FOR EACH ROW
BEGIN
    IF NEW.expiry_date <= NEW.collection_date THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Expiry date must be after collection date';
    END IF;
    IF NEW.quantity_ml <= 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Quantity must be positive';
    END IF;
END$$


DROP TRIGGER IF EXISTS trg_after_inventory_update$$
CREATE TRIGGER trg_after_inventory_update
AFTER UPDATE ON Blood_Inventory
FOR EACH ROW
BEGIN
    DECLARE v_total_ml INT;
    IF NEW.status != OLD.status AND NEW.status IN ('used','expired','discarded') THEN
        SELECT GetAvailableStock(NEW.blood_bank_id, NEW.blood_type) INTO v_total_ml;
        IF v_total_ml < 5000 THEN
            INSERT INTO Notification (user_id, type, title, message)
            SELECT s.user_id, 'low_stock',
                   CONCAT('Low Stock: ', NEW.blood_type),
                   CONCAT(NEW.blood_type, ' stock at blood bank is critically low (',
                          v_total_ml, ' ml). Initiate urgent collection.')
            FROM Staff s WHERE s.blood_bank_id = NEW.blood_bank_id;
        END IF;
    END IF;
END$$


DROP TRIGGER IF EXISTS trg_before_request_insert$$
CREATE TRIGGER trg_before_request_insert
BEFORE INSERT ON Blood_Request
FOR EACH ROW
BEGIN
    IF NEW.requester_type = 'family' THEN
        SET NEW.status = 'pending_verification';
    END IF;
END$$

DELIMITER ;

-- =============================================================
-- SECTION 3: SYNTHETIC DATA
-- NOTE: trg_after_request_insert is intentionally NOT yet created.
--       It will be created at the end of this section.
-- =============================================================

-- 1. USER
INSERT INTO `User` (user_id, email, password_hash, phone, role, full_name, city, state, is_active, created_at, last_login) VALUES
(1,  'admin@lifeline.in',           '$2b$12$hashed_admin1',    '9876543210', 'admin',             'Arjun Mehta',        'Amritsar',   'Punjab',        TRUE, '2026-01-01 08:00:00', '2026-04-30 09:00:00'),
(2,  'admin2@lifeline.in',          '$2b$12$hashed_admin2',    '9876543211', 'admin',             'Priya Sharma',       'Ludhiana',   'Punjab',        TRUE, '2026-01-02 08:00:00', '2026-04-29 10:00:00'),
(3,  'staff1@redcrossbb.in',        '$2b$12$hashed_staff1',    '9812340001', 'blood_bank_staff',  'Ravi Kumar',         'Amritsar',   'Punjab',        TRUE, '2026-01-03 09:00:00', '2026-04-30 08:30:00'),
(4,  'staff2@redcrossbb.in',        '$2b$12$hashed_staff2',    '9812340002', 'blood_bank_staff',  'Sunita Verma',       'Amritsar',   'Punjab',        TRUE, '2026-01-03 09:30:00', '2026-04-28 09:00:00'),
(5,  'staff3@lifeline.in',          '$2b$12$hashed_staff3',    '9812340003', 'blood_bank_staff',  'Mandeep Singh',      'Ludhiana',   'Punjab',        TRUE, '2026-01-04 10:00:00', '2026-04-30 07:45:00'),
(6,  'staff4@cityblood.in',         '$2b$12$hashed_staff4',    '9812340004', 'blood_bank_staff',  'Kavita Rao',         'Chandigarh', 'Chandigarh UT', TRUE, '2026-01-05 10:00:00', '2026-04-29 08:00:00'),
(7,  'hstaff1@fortishospital.in',   '$2b$12$hashed_hstaff1',   '9812340005', 'hospital_staff',    'Dr. Anil Kapoor',    'Amritsar',   'Punjab',        TRUE, '2026-01-06 11:00:00', '2026-04-30 10:00:00'),
(8,  'hstaff2@dmchospital.in',      '$2b$12$hashed_hstaff2',   '9812340006', 'hospital_staff',    'Dr. Neha Gupta',     'Ludhiana',   'Punjab',        TRUE, '2026-01-07 11:00:00', '2026-04-29 11:00:00'),
(9,  'hstaff3@pgimer.in',           '$2b$12$hashed_hstaff3',   '9812340007', 'hospital_staff',    'Dr. Ramesh Bhatia',  'Chandigarh', 'Chandigarh UT', TRUE, '2026-01-08 09:00:00', '2026-04-30 09:30:00'),
(10, 'donor1@gmail.com',            '$2b$12$hashed_d1',        '9900000001', 'donor',             'Gurpreet Singh',     'Amritsar',   'Punjab',        TRUE, '2026-01-10 12:00:00', '2026-04-15 08:00:00'),
(11, 'donor2@gmail.com',            '$2b$12$hashed_d2',        '9900000002', 'donor',             'Simran Kaur',        'Amritsar',   'Punjab',        TRUE, '2026-01-11 12:00:00', '2026-04-10 09:00:00'),
(12, 'donor3@gmail.com',            '$2b$12$hashed_d3',        '9900000003', 'donor',             'Harjeet Malhotra',   'Ludhiana',   'Punjab',        TRUE, '2026-01-12 13:00:00', '2026-04-20 10:00:00'),
(13, 'donor4@gmail.com',            '$2b$12$hashed_d4',        '9900000004', 'donor',             'Ananya Joshi',       'Chandigarh', 'Chandigarh UT', TRUE, '2026-01-13 13:00:00', '2026-04-05 11:00:00'),
(14, 'donor5@gmail.com',            '$2b$12$hashed_d5',        '9900000005', 'donor',             'Vikram Patel',       'Amritsar',   'Punjab',        TRUE, '2026-01-14 14:00:00', '2026-03-28 08:00:00'),
(15, 'donor6@gmail.com',            '$2b$12$hashed_d6',        '9900000006', 'donor',             'Pooja Nair',         'Ludhiana',   'Punjab',        TRUE, '2026-01-15 14:00:00', '2026-04-22 09:00:00'),
(16, 'donor7@gmail.com',            '$2b$12$hashed_d7',        '9900000007', 'donor',             'Amit Sharma',        'Chandigarh', 'Chandigarh UT', TRUE, '2026-01-16 15:00:00', '2026-04-18 10:00:00'),
(17, 'donor8@gmail.com',            '$2b$12$hashed_d8',        '9900000008', 'donor',             'Deepika Arora',      'Amritsar',   'Punjab',        TRUE, '2026-01-17 15:00:00', '2026-04-25 11:00:00'),
(18, 'donor9@gmail.com',            '$2b$12$hashed_d9',        '9900000009', 'donor',             'Rajesh Thakur',      'Ludhiana',   'Punjab',        TRUE, '2026-01-18 16:00:00', '2026-04-12 08:00:00'),
(19, 'donor10@gmail.com',           '$2b$12$hashed_d10',       '9900000010', 'donor',             'Meena Pillai',       'Chandigarh', 'Chandigarh UT', TRUE, '2026-01-19 16:00:00', '2026-04-08 09:00:00'),
(20, 'donor11@gmail.com',           '$2b$12$hashed_d11',       '9900000011', 'donor',             'Sukhbir Dhillon',    'Amritsar',   'Punjab',        TRUE, '2026-01-20 17:00:00', '2026-04-28 10:00:00'),
(21, 'donor12@gmail.com',           '$2b$12$hashed_d12',       '9900000012', 'donor',             'Aarti Saxena',       'Ludhiana',   'Punjab',        TRUE, '2026-01-21 17:00:00', '2026-04-16 11:00:00'),
(22, 'patient1@gmail.com',          '$2b$12$hashed_p1',        '9911000001', 'patient',           'Kunal Mehta',        'Amritsar',   'Punjab',        TRUE, '2026-02-01 10:00:00', '2026-04-29 12:00:00'),
(23, 'patient2@gmail.com',          '$2b$12$hashed_p2',        '9911000002', 'patient',           'Seema Bhatia',       'Ludhiana',   'Punjab',        TRUE, '2026-02-02 10:00:00', '2026-04-28 12:00:00'),
(24, 'patient3@gmail.com',          '$2b$12$hashed_p3',        '9911000003', 'patient',           'Rohit Bansal',       'Chandigarh', 'Chandigarh UT', TRUE, '2026-02-03 10:00:00', '2026-04-27 12:00:00');

-- 2. BLOOD_BANK
INSERT INTO Blood_Bank (blood_bank_id, name, address, city, state, pincode, phone, email, license_number, capacity_ml, latitude, longitude, operating_hours, is_verified, created_at) VALUES
(1, 'Red Cross Blood Bank Amritsar',    'Lawrence Road, Near Clock Tower',    'Amritsar',   'Punjab',        '143001', '0183-2501234', 'redcross.asr@bb.in',    'BBL-PB-2020-001', 200000, 31.633980, 74.872260, '8:00 AM - 8:00 PM', TRUE,  '2026-01-01 08:00:00'),
(2, 'Lifeline Blood Centre Ludhiana',   'Ferozepur Road, Model Town',         'Ludhiana',   'Punjab',        '141002', '0161-2401567', 'lifeline.ldh@bb.in',    'BBL-PB-2020-002', 180000, 30.900965, 75.857277, '24 Hours',          TRUE,  '2026-01-02 08:00:00'),
(3, 'City Blood Bank Chandigarh',       'Sector 32, Near PGI Hospital',       'Chandigarh', 'Chandigarh UT', '160030', '0172-2601890', 'cityblood.chd@bb.in',   'BBL-PB-2020-003', 250000, 30.764160, 76.801109, '7:00 AM - 9:00 PM', TRUE,  '2026-01-03 08:00:00'),
(4, 'Sewa Blood Bank Jalandhar',        'GT Road, Near Burlton Park',         'Jalandhar',  'Punjab',        '144001', '0181-2221345', 'sewa.jal@bb.in',        'BBL-PB-2021-004', 150000, 31.326015, 75.576180, '8:00 AM - 6:00 PM', TRUE,  '2026-01-04 08:00:00'),
(5, 'Guru Nanak Blood Centre Patiala',  'Rajpura Road, Sector 7',             'Patiala',    'Punjab',        '147001', '0175-2226789', 'gnanakblood.pat@bb.in', 'BBL-PB-2021-005', 120000, 30.339611, 76.374771, '8:00 AM - 7:00 PM', FALSE, '2026-01-05 08:00:00');

-- 3. HOSPITAL
INSERT INTO Hospital (hospital_id, name, address, city, state, pincode, phone, email, beds_available, emergency_contact, latitude, longitude, is_verified, created_at) VALUES
(1, 'Fortis Hospital Amritsar',           'Circular Road, Near Ritz Cinema',    'Amritsar',   'Punjab',        '143001', '0183-5003000', 'emergency@fortisasr.in',  120, '0183-5003911', 31.634070, 74.876540, TRUE,  '2026-01-05 09:00:00'),
(2, 'Dayanand Medical College Hospital',  'Tagore Nagar, Near Civil Lines',     'Ludhiana',   'Punjab',        '141001', '0161-3026070', 'emergency@dmcldh.in',     200, '0161-3026911', 30.912600, 75.851500, TRUE,  '2026-01-06 09:00:00'),
(3, 'PGIMER Chandigarh',                  'Sector 12, Near Rock Garden',        'Chandigarh', 'Chandigarh UT', '160012', '0172-2747585', 'emergency@pgimer.edu.in', 500, '0172-2747911', 30.764500, 76.778800, TRUE,  '2026-01-07 09:00:00'),
(4, 'SPS Hospital Ludhiana',              'Sherpur Chowk, GT Road',             'Ludhiana',   'Punjab',        '141003', '0161-5023000', 'emergency@spshospital.in',180, '0161-5023911', 30.895400, 75.842300, TRUE,  '2026-01-08 09:00:00'),
(5, 'Civil Hospital Jalandhar',           'Lajpat Nagar, Near GT Road',         'Jalandhar',  'Punjab',        '144001', '0181-2222100', 'civil.jal@punjabgov.in',  90,  '0181-2222911', 31.324700, 75.579600, FALSE, '2026-01-09 09:00:00');

-- 4. DONOR
INSERT INTO Donor (donor_id, user_id, blood_type, dob, gender, address, city, state, pincode, latitude, longitude, total_donations, last_donation_date, next_eligible_date, availability_status, weight_kg, is_emergency_donor, reward_points, donor_level, created_at) VALUES
(1,  10, 'O+',  '1992-05-14', 'M', '12 Majitha Road',   'Amritsar',   'Punjab',        '143001', 31.635000, 74.875000, 8,  '2026-02-10', '2026-05-10', 'available_after', 72.5, TRUE,  800,  'gold',     '2026-01-10 12:00:00'),
(2,  11, 'A+',  '1995-08-22', 'F', '45 Ranjit Avenue',  'Amritsar',   'Punjab',        '143001', 31.631000, 74.869000, 3,  '2026-01-20', '2026-04-20', 'available',       58.0, FALSE, 300,  'bronze',   '2026-01-11 12:00:00'),
(3,  12, 'B+',  '1988-11-30', 'M', '78 Model Town',     'Ludhiana',   'Punjab',        '141002', 30.905000, 75.855000, 12, '2026-03-05', '2026-06-05', 'available_after', 80.0, TRUE,  1200, 'platinum', '2026-01-12 13:00:00'),
(4,  13, 'AB-', '1998-03-17', 'F', '33 Sector 22',      'Chandigarh', 'Chandigarh UT', '160022', 30.742000, 76.784000, 2,  '2026-01-05', '2026-04-05', 'available',       54.0, FALSE, 200,  'bronze',   '2026-01-13 13:00:00'),
(5,  14, 'O-',  '1990-07-25', 'M', '21 Green Avenue',   'Amritsar',   'Punjab',        '143001', 31.629000, 74.872000, 6,  '2026-02-28', '2026-05-28', 'available_after', 75.0, TRUE,  600,  'silver',   '2026-01-14 14:00:00'),
(6,  15, 'A-',  '1993-12-09', 'F', '56 Gill Road',      'Ludhiana',   'Punjab',        '141003', 30.898000, 75.846000, 4,  '2026-03-15', '2026-06-15', 'available_after', 60.0, FALSE, 400,  'bronze',   '2026-01-15 14:00:00'),
(7,  16, 'B-',  '1985-04-03', 'M', '10 Sector 8',       'Chandigarh', 'Chandigarh UT', '160008', 30.748000, 76.796000, 9,  '2026-01-30', '2026-04-30', 'available_after', 68.0, TRUE,  900,  'gold',     '2026-01-16 15:00:00'),
(8,  17, 'AB+', '1997-09-18', 'F', '88 Lawrence Road',  'Amritsar',   'Punjab',        '143001', 31.637000, 74.870000, 1,  '2026-03-01', '2026-06-01', 'available_after', 52.0, FALSE, 100,  'bronze',   '2026-01-17 15:00:00'),
(9,  18, 'O+',  '1986-06-12', 'M', '15 Ferozpur Road',  'Ludhiana',   'Punjab',        '141001', 30.908000, 75.849000, 5,  '2026-04-01', '2026-07-01', 'available_after', 78.0, FALSE, 500,  'silver',   '2026-01-18 16:00:00'),
(10, 19, 'A+',  '1994-02-28', 'F', '22 Sector 45',      'Chandigarh', 'Chandigarh UT', '160045', 30.729000, 76.801000, 7,  '2026-02-20', '2026-05-20', 'available_after', 62.0, TRUE,  700,  'silver',   '2026-01-19 16:00:00'),
(11, 20, 'B+',  '1989-10-05', 'M', '3 Batala Road',     'Amritsar',   'Punjab',        '143001', 31.641000, 74.880000, 11, '2026-03-20', '2026-06-20', 'available_after', 82.0, TRUE,  1100, 'gold',     '2026-01-20 17:00:00'),
(12, 21, 'O-',  '1996-01-14', 'F', '67 Model Town',     'Ludhiana',   'Punjab',        '141002', 30.902000, 75.856000, 2,  '2026-04-10', '2026-07-10', 'available_after', 56.0, FALSE, 200,  'bronze',   '2026-01-21 17:00:00');

-- 5. STAFF
INSERT INTO Staff (staff_id, user_id, blood_bank_id, hospital_id, designation, employee_code, joined_date) VALUES
(1, 3, 1, NULL, 'Senior Phlebotomist',       'BB-ASR-001', '2026-01-03'),
(2, 4, 1, NULL, 'Lab Technician',            'BB-ASR-002', '2026-01-03'),
(3, 5, 2, NULL, 'Blood Bank Manager',        'BB-LDH-001', '2026-01-04'),
(4, 6, 3, NULL, 'Inventory Coordinator',     'BB-CHD-001', '2026-01-05'),
(5, 7, NULL, 1, 'Emergency Medical Officer', 'HP-ASR-001', '2026-01-06'),
(6, 8, NULL, 2, 'Transfusion Specialist',    'HP-LDH-001', '2026-01-07'),
(7, 9, NULL, 3, 'Senior Surgeon',            'HP-CHD-001', '2026-01-08');

-- 6. BLOOD_CAMP
INSERT INTO Blood_Camp (camp_id, blood_bank_id, organizer_name, location, city, state, start_date, end_date, target_units, collected_units, status, created_at) VALUES
(1, 1, 'Punjab Red Cross Society',  'Town Hall, Lawrence Road',          'Amritsar',   'Punjab',        '2026-01-15', '2026-01-15', 100, 87,  'completed', '2026-01-08 10:00:00'),
(2, 2, 'Rotary Club Ludhiana',      'Guru Nanak Dev Stadium',            'Ludhiana',   'Punjab',        '2026-02-12', '2026-02-12', 150, 142, 'completed', '2026-02-05 10:00:00'),
(3, 3, 'PGI Students Association',  'Sector 11 Community Centre',        'Chandigarh', 'Chandigarh UT', '2026-03-10', '2026-03-10', 200, 178, 'completed', '2026-03-01 10:00:00'),
(4, 1, 'Lions Club Amritsar',       'Golden Gate Mall Parking',          'Amritsar',   'Punjab',        '2026-04-20', '2026-04-21', 120, 103, 'completed', '2026-04-12 10:00:00'),
(5, 2, 'NSS NIT Jalandhar',         'NIT Campus Ground',                 'Jalandhar',  'Punjab',        '2026-05-05', '2026-05-06', 180, 0,   'upcoming',  '2026-04-25 10:00:00'),
(6, 3, 'Chandigarh Administration', 'Sector 17 Plaza',                   'Chandigarh', 'Chandigarh UT', '2026-05-15', '2026-05-16', 250, 0,   'upcoming',  '2026-04-28 10:00:00'),
(7, 4, 'Sewa Samiti Jalandhar',     'Burlton Park, GT Road',             'Jalandhar',  'Punjab',        '2026-04-01', '2026-04-02', 100, 98,  'completed', '2026-03-22 10:00:00'),
(8, 1, 'Army Welfare Fund',         'Military Station, Amritsar',        'Amritsar',   'Punjab',        '2026-04-28', '2026-04-30', 300, 290, 'completed', '2026-04-18 10:00:00');

-- 7. BLOOD_INVENTORY
INSERT INTO Blood_Inventory (inventory_id, blood_bank_id, donor_id, blood_type, component, quantity_ml, collection_date, expiry_date, status, qr_code, stored_at_temp, batch_number, created_at) VALUES
(1,  1, 1,    'O+',  'whole_blood', 450, '2026-02-10', '2026-04-10', 'used',      'QR-BB1-001', 4.0,   'BATCH-2026-B1-01', '2026-02-10 10:00:00'),
(2,  1, 2,    'A+',  'whole_blood', 450, '2026-01-20', '2026-03-20', 'used',      'QR-BB1-002', 4.0,   'BATCH-2026-B1-02', '2026-01-20 11:00:00'),
(3,  1, 5,    'O-',  'whole_blood', 450, '2026-02-28', '2026-04-28', 'expired',   'QR-BB1-003', 4.0,   'BATCH-2026-B1-03', '2026-02-28 09:00:00'),
(4,  1, 7,    'B-',  'rbc',         300, '2026-01-30', '2026-03-30', 'expired',   'QR-BB1-004', 4.0,   'BATCH-2026-B1-04', '2026-01-30 10:00:00'),
(5,  1, NULL, 'A+',  'plasma',      250, '2026-03-15', '2026-09-15', 'available', 'QR-BB1-005', -18.0, 'BATCH-2026-B1-05', '2026-03-15 12:00:00'),
(6,  1, NULL, 'O+',  'platelets',   300, '2026-04-25', '2026-05-02', 'available', 'QR-BB1-006', 22.0,  'BATCH-2026-B1-06', '2026-04-25 09:00:00'),
(7,  1, NULL, 'AB+', 'whole_blood', 450, '2026-04-10', '2026-06-10', 'available', 'QR-BB1-007', 4.0,   'BATCH-2026-B1-07', '2026-04-10 10:00:00'),
(8,  1, NULL, 'B+',  'rbc',         300, '2026-04-18', '2026-06-18', 'available', 'QR-BB1-008', 4.0,   'BATCH-2026-B1-08', '2026-04-18 11:00:00'),
(9,  1, NULL, 'O+',  'ffp',         250, '2026-04-20', '2026-10-20', 'available', 'QR-BB1-009', -18.0, 'BATCH-2026-B1-09', '2026-04-20 09:00:00'),
(10, 1, NULL, 'A-',  'whole_blood', 450, '2026-04-22', '2026-06-22', 'reserved',  'QR-BB1-010', 4.0,   'BATCH-2026-B1-10', '2026-04-22 10:00:00'),
(11, 2, 3,    'B+',  'whole_blood', 450, '2026-03-05', '2026-05-05', 'available', 'QR-BB2-001', 4.0,   'BATCH-2026-B2-01', '2026-03-05 09:00:00'),
(12, 2, 6,    'A-',  'rbc',         300, '2026-03-15', '2026-05-15', 'available', 'QR-BB2-002', 4.0,   'BATCH-2026-B2-02', '2026-03-15 10:00:00'),
(13, 2, 9,    'O+',  'plasma',      250, '2026-04-01', '2026-10-01', 'available', 'QR-BB2-003', -18.0, 'BATCH-2026-B2-03', '2026-04-01 11:00:00'),
(14, 2, 12,   'O-',  'whole_blood', 450, '2026-04-10', '2026-06-10', 'available', 'QR-BB2-004', 4.0,   'BATCH-2026-B2-04', '2026-04-10 09:00:00'),
(15, 2, NULL, 'AB+', 'platelets',   300, '2026-04-28', '2026-05-05', 'available', 'QR-BB2-005', 22.0,  'BATCH-2026-B2-05', '2026-04-28 10:00:00'),
(16, 2, NULL, 'B+',  'ffp',         250, '2026-04-15', '2026-10-15', 'available', 'QR-BB2-006', -18.0, 'BATCH-2026-B2-06', '2026-04-15 09:00:00'),
(17, 2, NULL, 'A+',  'whole_blood', 450, '2026-04-20', '2026-06-20', 'available', 'QR-BB2-007', 4.0,   'BATCH-2026-B2-07', '2026-04-20 10:00:00'),
(18, 2, NULL, 'O+',  'rbc',         300, '2026-04-22', '2026-06-22', 'available', 'QR-BB2-008', 4.0,   'BATCH-2026-B2-08', '2026-04-22 11:00:00'),
(19, 3, 4,    'AB-', 'whole_blood', 450, '2026-01-05', '2026-03-05', 'used',      'QR-BB3-001', 4.0,   'BATCH-2026-B3-01', '2026-01-05 09:00:00'),
(20, 3, 10,   'A+',  'rbc',         300, '2026-02-20', '2026-04-20', 'used',      'QR-BB3-002', 4.0,   'BATCH-2026-B3-02', '2026-02-20 10:00:00'),
(21, 3, NULL, 'B-',  'whole_blood', 450, '2026-04-05', '2026-06-05', 'available', 'QR-BB3-003', 4.0,   'BATCH-2026-B3-03', '2026-04-05 09:00:00'),
(22, 3, NULL, 'O+',  'plasma',      250, '2026-04-12', '2026-10-12', 'available', 'QR-BB3-004', -18.0, 'BATCH-2026-B3-04', '2026-04-12 10:00:00'),
(23, 3, NULL, 'AB+', 'whole_blood', 450, '2026-04-15', '2026-06-15', 'available', 'QR-BB3-005', 4.0,   'BATCH-2026-B3-05', '2026-04-15 11:00:00'),
(24, 3, NULL, 'A+',  'platelets',   300, '2026-04-27', '2026-05-04', 'available', 'QR-BB3-006', 22.0,  'BATCH-2026-B3-06', '2026-04-27 09:00:00'),
(25, 3, NULL, 'O-',  'ffp',         250, '2026-04-25', '2026-10-25', 'available', 'QR-BB3-007', -18.0, 'BATCH-2026-B3-07', '2026-04-25 10:00:00'),
(26, 3, NULL, 'B+',  'rbc',         300, '2026-04-29', '2026-06-29', 'available', 'QR-BB3-008', 4.0,   'BATCH-2026-B3-08', '2026-04-29 09:00:00'),
(27, 4, NULL, 'A+',  'whole_blood', 450, '2026-04-01', '2026-06-01', 'available', 'QR-BB4-001', 4.0,   'BATCH-2026-B4-01', '2026-04-01 09:00:00'),
(28, 4, NULL, 'O+',  'whole_blood', 450, '2026-04-10', '2026-06-10', 'available', 'QR-BB4-002', 4.0,   'BATCH-2026-B4-02', '2026-04-10 10:00:00'),
(29, 4, NULL, 'B+',  'plasma',      250, '2026-04-15', '2026-10-15', 'available', 'QR-BB4-003', -18.0, 'BATCH-2026-B4-03', '2026-04-15 09:00:00'),
(30, 4, NULL, 'AB-', 'rbc',         300, '2026-04-18', '2026-06-18', 'reserved',  'QR-BB4-004', 4.0,   'BATCH-2026-B4-04', '2026-04-18 10:00:00');

-- 8. BLOOD_REQUEST
-- trg_after_request_insert does NOT exist yet → no Error 1442 possible
INSERT INTO Blood_Request (request_id, hospital_id, requested_by, verified_by, blood_type, component, quantity_ml, urgency_level, requester_type, status, patient_name, reason, required_by, created_at, fulfilled_at, alert_radius_km) VALUES
(1,  1, 22, 5,    'O+',  'whole_blood', 450, 'critical', 'hospital', 'fulfilled',            'Ram Lal Sharma',  'Trauma surgery',          '2026-01-25 12:00:00', '2026-01-25 08:00:00', '2026-01-25 11:00:00', 10),
(2,  2, 23, 6,    'A-',  'rbc',         300, 'urgent',   'hospital', 'fulfilled',            'Sunita Devi',     'Anemia treatment',        '2026-02-15 18:00:00', '2026-02-15 10:00:00', '2026-02-15 16:30:00', 15),
(3,  3, 24, 7,    'AB-', 'whole_blood', 900, 'critical', 'hospital', 'fulfilled',            'Mohinder Kaur',   'C-section emergency',     '2026-01-10 08:00:00', '2026-01-09 22:00:00', '2026-01-10 06:00:00', 20),
(4,  1, 22, 5,    'B+',  'platelets',   600, 'regular',  'hospital', 'fulfilled',            'Ankit Grover',    'Chemotherapy support',    '2026-02-28 16:00:00', '2026-02-27 09:00:00', '2026-02-28 14:00:00', 5),
(5,  2, NULL, 6,  'O-',  'whole_blood', 450, 'critical', 'family',   'pending_verification', 'Rajinder Singh',  'Road accident victim',    '2026-05-01 14:00:00', '2026-04-30 20:00:00', NULL,                  25),
(6,  3, 23, 7,    'A+',  'plasma',      500, 'urgent',   'hospital', 'active',               'Preethi Nair',    'Liver disease',           '2026-05-02 10:00:00', '2026-04-30 15:00:00', NULL,                  10),
(7,  4, NULL, NULL,'B-',  'rbc',        300, 'regular',  'hospital', 'pending_verification', 'Balwinder Kaur',  'Thalassemia monthly',     '2026-05-05 12:00:00', '2026-04-30 11:00:00', NULL,                  5),
(8,  1, NULL, 5,  'AB+', 'whole_blood', 450, 'urgent',   'hospital', 'active',               'Gurleen Sidhu',   'Kidney transplant prep',  '2026-05-03 09:00:00', '2026-04-29 14:00:00', NULL,                  15),
(9,  2, 24, 6,    'O+',  'ffp',         750, 'critical', 'hospital', 'fulfilled',            'Harpal Dhaliwal', 'Massive haemorrhage',     '2026-03-20 06:00:00', '2026-03-19 22:00:00', '2026-03-20 05:30:00', 30),
(10, 5, NULL, NULL,'A+', 'whole_blood', 450, 'urgent',   'family',   'cancelled',            'Manjit Kaur',     'Elective surgery',        '2026-04-15 12:00:00', '2026-04-13 10:00:00', NULL,                  10);

-- 9. DONATION
-- trg_after_donation_insert fires here and updates Donor stats.
-- We reset stats to correct values afterward.
INSERT INTO Donation (donation_id, donor_id, blood_bank_id, staff_id, camp_id, donation_date, quantity_ml, hemoglobin_level, bp_systolic, bp_diastolic, weight_kg, status, notes, created_at) VALUES
(1,  1,  1, 1, NULL, '2026-02-10', 450, 14.2, 120, 78, 72.5, 'completed', 'Regular scheduled donation',     '2026-02-10 10:00:00'),
(2,  2,  1, 1, 1,    '2026-01-20', 450, 12.8, 115, 75, 58.0, 'completed', 'Camp donation at Town Hall',     '2026-01-20 11:00:00'),
(3,  3,  2, 3, 2,    '2026-03-05', 450, 15.1, 122, 80, 80.0, 'completed', 'Regular donation Ludhiana camp', '2026-03-05 09:00:00'),
(4,  4,  3, 4, NULL, '2026-01-05', 450, 13.5, 110, 72, 54.0, 'completed', NULL,                             '2026-01-05 09:00:00'),
(5,  5,  1, 1, NULL, '2026-02-28', 450, 14.8, 118, 76, 75.0, 'completed', 'Emergency O- donor',             '2026-02-28 09:00:00'),
(6,  6,  2, 3, 2,    '2026-03-15', 450, 12.5, 112, 70, 60.0, 'completed', NULL,                             '2026-03-15 10:00:00'),
(7,  7,  3, 4, 3,    '2026-01-30', 450, 13.9, 125, 82, 68.0, 'completed', 'PGI camp donation',              '2026-01-30 10:00:00'),
(8,  8,  1, 2, 4,    '2026-03-01', 450, 12.1, 108, 68, 52.0, 'completed', 'Lions club camp',                '2026-03-01 10:00:00'),
(9,  9,  2, 3, NULL, '2026-04-01', 450, 14.5, 119, 77, 78.0, 'completed', NULL,                             '2026-04-01 11:00:00'),
(10, 10, 3, 4, 3,    '2026-02-20', 450, 13.2, 116, 74, 62.0, 'completed', 'Sector 11 camp donation',        '2026-02-20 10:00:00'),
(11, 11, 1, 1, 8,    '2026-03-20', 450, 15.0, 124, 80, 82.0, 'completed', 'Army welfare camp donation',     '2026-03-20 09:00:00'),
(12, 12, 2, 3, NULL, '2026-04-10', 450, 12.3, 110, 70, 56.0, 'completed', NULL,                             '2026-04-10 09:00:00'),
(13, 1,  1, 1, NULL, '2026-01-10', 450, 14.0, 121, 79, 73.0, 'completed', 'Previous donation record',       '2026-01-10 10:00:00'),
(14, 3,  2, 3, NULL, '2026-01-15', 450, 15.3, 123, 81, 80.0, 'completed', 'Previous donation record',       '2026-01-15 09:00:00'),
(15, 5,  1, 2, 1,    '2026-01-15', 450, 14.6, 117, 75, 75.5, 'deferred',  'Deferred: recent tattoo',        '2026-01-15 10:00:00'),
(16, 7,  3, 4, 7,    '2026-04-01', 450, 13.7, 124, 81, 68.5, 'completed', 'Jalandhar camp donation',        '2026-04-01 10:00:00');

-- Reset donor stats to authoritative values
UPDATE Donor SET total_donations = 8,  last_donation_date = '2026-02-10', next_eligible_date = '2026-05-10', donor_level = 'gold',     reward_points = 800  WHERE donor_id = 1;
UPDATE Donor SET total_donations = 3,  last_donation_date = '2026-01-20', next_eligible_date = '2026-04-20', donor_level = 'bronze',   reward_points = 300  WHERE donor_id = 2;
UPDATE Donor SET total_donations = 12, last_donation_date = '2026-03-05', next_eligible_date = '2026-06-05', donor_level = 'platinum', reward_points = 1200 WHERE donor_id = 3;
UPDATE Donor SET total_donations = 2,  last_donation_date = '2026-01-05', next_eligible_date = '2026-04-05', donor_level = 'bronze',   reward_points = 200  WHERE donor_id = 4;
UPDATE Donor SET total_donations = 6,  last_donation_date = '2026-02-28', next_eligible_date = '2026-05-28', donor_level = 'silver',   reward_points = 600  WHERE donor_id = 5;
UPDATE Donor SET total_donations = 4,  last_donation_date = '2026-03-15', next_eligible_date = '2026-06-15', donor_level = 'bronze',   reward_points = 400  WHERE donor_id = 6;
UPDATE Donor SET total_donations = 9,  last_donation_date = '2026-04-01', next_eligible_date = '2026-07-01', donor_level = 'gold',     reward_points = 900  WHERE donor_id = 7;
UPDATE Donor SET total_donations = 1,  last_donation_date = '2026-03-01', next_eligible_date = '2026-06-01', donor_level = 'bronze',   reward_points = 100  WHERE donor_id = 8;
UPDATE Donor SET total_donations = 5,  last_donation_date = '2026-04-01', next_eligible_date = '2026-07-01', donor_level = 'silver',   reward_points = 500  WHERE donor_id = 9;
UPDATE Donor SET total_donations = 7,  last_donation_date = '2026-02-20', next_eligible_date = '2026-05-20', donor_level = 'silver',   reward_points = 700  WHERE donor_id = 10;
UPDATE Donor SET total_donations = 11, last_donation_date = '2026-03-20', next_eligible_date = '2026-06-20', donor_level = 'gold',     reward_points = 1100 WHERE donor_id = 11;
UPDATE Donor SET total_donations = 2,  last_donation_date = '2026-04-10', next_eligible_date = '2026-07-10', donor_level = 'bronze',   reward_points = 200  WHERE donor_id = 12;

-- 10. HEALTH_RECORD
INSERT IGNORE INTO Health_Record (record_id, donation_id, donor_id, hemoglobin_g_dl, bp_systolic, bp_diastolic, weight_kg, pulse_rate, temperature, is_eligible, deferral_reason, recorded_at) VALUES
(1,  1,  1,  14.2, 120, 78, 72.5, 72, 36.8, TRUE,  NULL,                   '2026-02-10 09:30:00'),
(2,  2,  2,  12.8, 115, 75, 58.0, 78, 36.6, TRUE,  NULL,                   '2026-01-20 10:30:00'),
(3,  3,  3,  15.1, 122, 80, 80.0, 70, 36.7, TRUE,  NULL,                   '2026-03-05 08:30:00'),
(4,  4,  4,  13.5, 110, 72, 54.0, 80, 36.9, TRUE,  NULL,                   '2026-01-05 08:30:00'),
(5,  5,  5,  14.8, 118, 76, 75.0, 74, 36.8, TRUE,  NULL,                   '2026-02-28 08:30:00'),
(6,  6,  6,  12.5, 112, 70, 60.0, 82, 37.0, TRUE,  NULL,                   '2026-03-15 09:30:00'),
(7,  7,  7,  13.9, 125, 82, 68.0, 68, 36.7, TRUE,  NULL,                   '2026-01-30 09:30:00'),
(8,  8,  8,  12.1, 108, 68, 52.0, 84, 36.6, TRUE,  NULL,                   '2026-03-01 09:30:00'),
(9,  9,  9,  14.5, 119, 77, 78.0, 76, 36.9, TRUE,  NULL,                   '2026-04-01 10:30:00'),
(10, 10, 10, 13.2, 116, 74, 62.0, 79, 36.8, TRUE,  NULL,                   '2026-02-20 09:30:00'),
(11, 11, 11, 15.0, 124, 80, 82.0, 71, 36.7, TRUE,  NULL,                   '2026-03-20 08:30:00'),
(12, 12, 12, 12.3, 110, 70, 56.0, 83, 36.9, TRUE,  NULL,                   '2026-04-10 08:30:00'),
(13, 13, 1,  14.0, 121, 79, 73.0, 73, 36.8, TRUE,  NULL,                   '2026-01-10 09:30:00'),
(14, 14, 3,  15.3, 123, 81, 80.0, 70, 36.7, TRUE,  NULL,                   '2026-01-15 08:30:00'),
(15, 15, 5,  14.6, 117, 75, 75.5, 75, 36.8, FALSE, 'Recent tattoo (<6mo)', '2026-01-15 09:30:00'),
(16, 16, 7,  13.7, 124, 81, 68.5, 69, 36.7, TRUE,  NULL,                   '2026-04-01 09:30:00');

ALTER TABLE Health_Record AUTO_INCREMENT = 17;

-- 11. AMBULANCE
INSERT INTO Ambulance (ambulance_id, blood_bank_id, vehicle_number, driver_name, driver_phone, gps_latitude, gps_longitude, status, last_updated) VALUES
(1, 1, 'PB02AB1234', 'Balvinder Toor', '9855000001', 31.633000, 74.872000, 'available',   '2026-04-30 18:00:00'),
(2, 1, 'PB02AB5678', 'Jasveer Singh',  '9855000002', 31.629000, 74.876000, 'dispatched',  '2026-04-30 20:30:00'),
(3, 2, 'PB10CD2345', 'Gurmail Sandhu', '9855000003', 30.903000, 75.851000, 'available',   '2026-04-30 19:00:00'),
(4, 2, 'PB10CD6789', 'Satpal Dhiman',  '9855000004', 30.897000, 75.860000, 'maintenance', '2026-04-28 10:00:00'),
(5, 3, 'CH01EF1357', 'Ramesh Negi',    '9855000005', 30.760000, 76.798000, 'available',   '2026-04-30 18:30:00'),
(6, 3, 'CH01EF2468', 'Suresh Thapa',   '9855000006', 30.770000, 76.805000, 'available',   '2026-04-30 17:00:00'),
(7, 4, 'PB06GH1111', 'Harpreet Gill',  '9855000007', 31.320000, 75.575000, 'available',   '2026-04-30 16:00:00');

-- 12. BADGE
INSERT IGNORE INTO Badge (badge_id, donor_id, badge_type, awarded_at) VALUES
(1,  1,  'first_drop',      '2026-01-10 12:00:00'),
(2,  1,  'silver_donor',    '2026-02-10 10:30:00'),
(3,  1,  'gold_donor',      '2026-03-10 10:30:00'),
(4,  1,  'emergency_hero',  '2026-03-10 11:00:00'),
(5,  2,  'first_drop',      '2026-01-20 11:30:00'),
(6,  2,  'bronze_donor',    '2026-01-20 11:30:00'),
(7,  3,  'first_drop',      '2025-01-12 09:00:00'),
(8,  3,  'silver_donor',    '2025-06-05 09:30:00'),
(9,  3,  'gold_donor',      '2025-12-05 09:30:00'),
(10, 3,  'platinum_donor',  '2026-03-05 09:30:00'),
(11, 3,  'streak_12',       '2026-03-05 09:30:00'),
(12, 3,  'life_saver_10',   '2026-03-05 09:30:00'),
(13, 4,  'first_drop',      '2026-01-05 09:30:00'),
(14, 5,  'first_drop',      '2025-08-28 09:00:00'),
(15, 5,  'silver_donor',    '2026-02-28 09:30:00'),
(16, 5,  'emergency_hero',  '2026-02-28 09:30:00'),
(17, 7,  'first_drop',      '2025-01-30 10:00:00'),
(18, 7,  'gold_donor',      '2026-01-30 10:30:00'),
(19, 7,  'streak_6',        '2026-01-30 10:30:00'),
(20, 11, 'first_drop',      '2024-01-20 09:00:00'),
(21, 11, 'silver_donor',    '2024-09-20 09:30:00'),
(22, 11, 'gold_donor',      '2025-06-20 09:30:00'),
(23, 11, 'streak_6',        '2025-06-20 09:30:00'),
(24, 10, 'first_drop',      '2025-01-19 09:00:00'),
(25, 10, 'silver_donor',    '2025-09-20 09:30:00'),
(26, 10, 'blood_ambassador','2026-02-20 09:30:00'),
(27, 8,  'first_drop',      '2026-03-01 10:30:00'),
(28, 2,  'camp_organizer',  '2026-01-15 18:00:00');

ALTER TABLE Badge AUTO_INCREMENT = 29;

-- 13. NOTIFICATION
INSERT IGNORE INTO Notification (notification_id, user_id, type, title, message, is_read, created_at) VALUES
(1,  10, 'donation_due',      'Time to Donate Again!',               'You are eligible to donate blood again from May 10, 2026. Book your appointment at Red Cross Blood Bank Amritsar.',                         FALSE, '2026-05-01 08:00:00'),
(2,  3,  'expiry_alert',      'Blood Units Expiring Soon',           '2 units of platelets (QR-BB1-006) are expiring within 7 days. Please prioritize their use or arrange transfer.',                           FALSE, '2026-04-30 09:00:00'),
(3,  4,  'low_stock',         'Critical: O- Stock Low',              'O- blood type stock at City Blood Bank Chandigarh is critically low (< 5000 ml). Please initiate emergency procurement.',                   FALSE, '2026-04-29 10:00:00'),
(4,  22, 'emergency_request', 'Blood Request Update',                'Your blood request (O+, 450 ml) has been fulfilled. Please coordinate with Fortis Hospital Amritsar for collection.',                      TRUE,  '2026-01-25 11:00:00'),
(5,  10, 'badge_earned',      'New Badge: Gold Donor!',              'Congratulations Gurpreet! You have earned the Gold Donor badge for 8 lifetime donations. Thank you for saving lives!',                      TRUE,  '2026-03-10 10:30:00'),
(6,  12, 'badge_earned',      'New Badge: Platinum Donor!',          'Congratulations Harjeet! You have earned the Platinum Donor badge for 12 lifetime donations. You are a true lifesaver!',                    FALSE, '2026-03-05 09:30:00'),
(7,  3,  'emergency_request', 'CRITICAL: O- Blood Needed Urgently',  'Fortis Hospital Amritsar requires O- blood urgently. Patient: Rajinder Singh, Road accident. Coordinate immediately.',                      FALSE, '2026-04-30 20:05:00'),
(8,  14, 'emergency_request', 'Emergency Blood Request Near You',    'A critical O- blood request is active near Amritsar. As an emergency donor, your help is requested. Please contact 9876543210.',             FALSE, '2026-04-30 20:10:00'),
(9,  5,  'camp_upcoming',     'Blood Camp Starting Soon - Ludhiana', 'NSS NIT Jalandhar Blood Camp on May 5-6, 2026. Target: 180 units. Your participation is vital. Register now.',                              FALSE, '2026-04-28 09:00:00'),
(10, 6,  'camp_upcoming',     'Blood Camp Announced - Chandigarh',   'Chandigarh Administration Camp at Sector 17 Plaza, May 15-16, 2026. Target: 250 units. Mobilize donors in your network.',                   FALSE, '2026-04-28 09:30:00'),
(11, 23, 'request_fulfilled', 'Blood Request Fulfilled',             'Your blood request (A-, 300 ml RBC) for patient Sunita Devi has been fulfilled by Lifeline Blood Centre Ludhiana.',                         TRUE,  '2026-02-15 16:30:00'),
(12, 16, 'donation_due',      'You Can Donate Again!',               'Gurpreet, your next eligible donation date is April 30, 2026. You may now book your next appointment.',                                      FALSE, '2026-04-30 07:00:00'),
(13, 3,  'low_stock',         'Platelets Stock Alert - BB1',         'Platelets stock at Red Cross Blood Bank Amritsar is running below safe threshold. Action required within 48 hours.',                         FALSE, '2026-04-29 11:00:00'),
(14, 24, 'health_alert',      'Pre-Donation Health Tips',            'Drink plenty of water and eat iron-rich foods before your next donation. Avoid alcohol 24 hours prior.',                                     TRUE,  '2026-04-27 08:00:00'),
(15, 1,  'expiry_alert',      '[Admin] Multiple Units Expiring',     '3 blood inventory units across all blood banks expire within 7 days. Review the Expiring_Soon view and take action.',                        FALSE, '2026-04-30 06:00:00');

ALTER TABLE Notification AUTO_INCREMENT = 100;

-- 14. DONOR_CAMP_REGISTRATION
INSERT INTO Donor_Camp_Registration (donor_id, camp_id, registered_at, attended) VALUES
(2,  1, '2026-01-10 14:00:00', TRUE),
(5,  1, '2026-01-11 10:00:00', FALSE),
(1,  1, '2026-01-12 09:00:00', TRUE),
(11, 1, '2026-01-13 11:00:00', TRUE),
(3,  2, '2026-02-06 09:00:00', TRUE),
(6,  2, '2026-02-07 10:00:00', TRUE),
(9,  2, '2026-02-08 11:00:00', TRUE),
(12, 2, '2026-02-08 12:00:00', TRUE),
(4,  3, '2026-03-02 09:00:00', TRUE),
(7,  3, '2026-03-03 10:00:00', TRUE),
(10, 3, '2026-03-04 11:00:00', TRUE),
(1,  4, '2026-04-13 09:00:00', TRUE),
(2,  4, '2026-04-14 10:00:00', TRUE),
(8,  4, '2026-04-14 11:00:00', TRUE),
(11, 4, '2026-04-15 09:00:00', TRUE),
(7,  7, '2026-03-23 09:00:00', TRUE),
(1,  8, '2026-04-20 10:00:00', TRUE),
(3,  8, '2026-04-20 11:00:00', TRUE),
(11, 8, '2026-04-21 09:00:00', TRUE),
(1,  5, '2026-04-26 09:00:00', FALSE),
(3,  5, '2026-04-27 10:00:00', FALSE),
(5,  5, '2026-04-28 11:00:00', FALSE),
(9,  5, '2026-04-29 09:00:00', FALSE),
(2,  6, '2026-04-29 10:00:00', FALSE),
(4,  6, '2026-04-29 11:00:00', FALSE),
(10, 6, '2026-04-30 09:00:00', FALSE);

-- 15. REQUEST_FULFILLMENT
INSERT IGNORE INTO Request_Fulfillment (fulfillment_id, request_id, blood_bank_id, inventory_id, quantity_ml, fulfilled_at, staff_id) VALUES
(1, 1,  1, 1,  450, '2026-01-25 11:00:00', 1),
(2, 2,  2, 12, 300, '2026-02-15 16:30:00', 3),
(3, 3,  3, 19, 450, '2026-01-10 06:00:00', 4),
(4, 3,  3, 20, 450, '2026-01-10 06:30:00', 4),
(5, 4,  1, 2,  450, '2026-02-28 14:00:00', 1),
(6, 9,  2, 13, 750, '2026-03-20 05:30:00', 3);

ALTER TABLE Request_Fulfillment AUTO_INCREMENT = 7;

-- =============================================================
-- SECTION 4: CREATE trg_after_request_insert NOW (after data)
-- This is the key fix for Error 1442.
-- =============================================================

DELIMITER $$
DROP TRIGGER IF EXISTS trg_after_request_insert$$
CREATE TRIGGER trg_after_request_insert
AFTER INSERT ON Blood_Request
FOR EACH ROW
BEGIN
    IF NEW.urgency_level = 'critical' AND NEW.requester_type = 'hospital' THEN
        CALL BroadcastEmergencyAlert(NEW.request_id);
    END IF;
END$$
DELIMITER ;

-- =============================================================
-- Re-enable FK checks
-- =============================================================
SET FOREIGN_KEY_CHECKS = 1;

-- =============================================================
-- SECTION 5: SELECT QUERIES (run manually to verify / test)
-- =============================================================

-- Q1: Donor donation history with blood bank
SELECT
    u.full_name AS donor_name,
    d.blood_type,
    don.donation_date,
    don.quantity_ml,
    bb.name     AS blood_bank,
    bb.city,
    don.hemoglobin_level
FROM Donor d
JOIN `User` u       ON d.user_id         = u.user_id
JOIN Donation don   ON don.donor_id      = d.donor_id
JOIN Blood_Bank bb  ON don.blood_bank_id = bb.blood_bank_id
ORDER BY don.donation_date DESC;

-- Q2: Donors who donated more than average
SELECT
    u.full_name,
    d.blood_type,
    d.total_donations,
    d.donor_level
FROM Donor d
JOIN `User` u ON d.user_id = u.user_id
WHERE d.total_donations > (SELECT AVG(total_donations) FROM Donor)
ORDER BY d.total_donations DESC;

-- Q3: Blood type distribution per blood bank
SELECT
    bb.name AS blood_bank,
    bi.blood_type,
    COUNT(*)            AS units,
    SUM(bi.quantity_ml) AS total_ml
FROM Blood_Inventory bi
JOIN Blood_Bank bb ON bi.blood_bank_id = bb.blood_bank_id
WHERE bi.status = 'available' AND bi.expiry_date > CURDATE()
GROUP BY bb.blood_bank_id, bb.name, bi.blood_type
HAVING SUM(bi.quantity_ml) > 0
ORDER BY bb.name, bi.blood_type;

-- Q4: Cities with more than 50 registered donors
SELECT
    u.city,
    COUNT(DISTINCT d.donor_id) AS donor_count
FROM Donor d
JOIN `User` u ON d.user_id = u.user_id
GROUP BY u.city
HAVING donor_count > 50
ORDER BY donor_count DESC;

-- Q5: Monthly donation trends (last 12 months)
SELECT
    DATE_FORMAT(donation_date, '%Y-%m') AS month,
    COUNT(*)         AS donations,
    SUM(quantity_ml) AS total_ml,
    COUNT(*) * 3     AS lives_potentially_saved
FROM Donation
WHERE donation_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
  AND status = 'completed'
GROUP BY month
ORDER BY month;

-- Q6: Critical requests unfulfilled > 30 minutes
SELECT
    br.request_id,
    br.urgency_level,
    br.blood_type,
    br.patient_name,
    h.name AS hospital,
    TIMESTAMPDIFF(MINUTE, br.created_at, NOW()) AS minutes_elapsed
FROM Blood_Request br
JOIN Hospital h ON br.hospital_id = h.hospital_id
WHERE br.status = 'active'
  AND br.urgency_level = 'critical'
  AND TIMESTAMPDIFF(MINUTE, br.created_at, NOW()) > 30
ORDER BY minutes_elapsed DESC;

-- Q7: Wastage report
SELECT
    bb.name          AS blood_bank,
    bi.blood_type,
    COUNT(*)         AS expired_units,
    SUM(bi.quantity_ml) AS wasted_ml
FROM Blood_Inventory bi
JOIN Blood_Bank bb ON bi.blood_bank_id = bb.blood_bank_id
WHERE bi.status = 'expired'
GROUP BY bb.blood_bank_id, bb.name, bi.blood_type
ORDER BY wasted_ml DESC;

-- =============================================================
-- VERIFICATION COUNTS (uncomment to run)
-- =============================================================
-- SELECT 'User'                    AS tbl, COUNT(*) AS cnt FROM `User`
-- UNION ALL SELECT 'Blood_Bank',              COUNT(*) FROM Blood_Bank
-- UNION ALL SELECT 'Hospital',               COUNT(*) FROM Hospital
-- UNION ALL SELECT 'Donor',                  COUNT(*) FROM Donor
-- UNION ALL SELECT 'Staff',                  COUNT(*) FROM Staff
-- UNION ALL SELECT 'Blood_Inventory',        COUNT(*) FROM Blood_Inventory
-- UNION ALL SELECT 'Blood_Request',          COUNT(*) FROM Blood_Request
-- UNION ALL SELECT 'Donation',               COUNT(*) FROM Donation
-- UNION ALL SELECT 'Health_Record',          COUNT(*) FROM Health_Record
-- UNION ALL SELECT 'Blood_Camp',             COUNT(*) FROM Blood_Camp
-- UNION ALL SELECT 'Ambulance',              COUNT(*) FROM Ambulance
-- UNION ALL SELECT 'Badge',                  COUNT(*) FROM Badge
-- UNION ALL SELECT 'Notification',           COUNT(*) FROM Notification
-- UNION ALL SELECT 'Donor_Camp_Registration',COUNT(*) FROM Donor_Camp_Registration
-- UNION ALL SELECT 'Request_Fulfillment',    COUNT(*) FROM Request_Fulfillment;
-- Expected: 24, 5, 5, 12, 7, 30, 10, 16, 16, 8, 7, 28, 15, 27, 6
