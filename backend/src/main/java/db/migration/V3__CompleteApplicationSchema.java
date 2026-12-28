package db.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.sql.Statement;

public class V3__CompleteApplicationSchema extends BaseJavaMigration {

    @Override
    public void migrate(Context context) throws Exception {
        Connection connection = context.getConnection();
        execute(connection, """
                CREATE TABLE IF NOT EXISTS app_users (
                    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    email VARCHAR(320) NOT NULL UNIQUE,
                    password_hash VARCHAR(100) NOT NULL,
                    enabled BIT NOT NULL DEFAULT 1,
                    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
                )
                """);
        execute(connection, """
                CREATE TABLE IF NOT EXISTS team_memberships (
                    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    user_id BIGINT NOT NULL,
                    team_id BIGINT NOT NULL,
                    role VARCHAR(16) NOT NULL,
                    enabled BIT NOT NULL DEFAULT 1,
                    CONSTRAINT uk_team_membership_user_team UNIQUE (user_id, team_id),
                    CONSTRAINT fk_team_memberships_user FOREIGN KEY (user_id) REFERENCES app_users (id),
                    CONSTRAINT fk_team_memberships_team FOREIGN KEY (team_id) REFERENCES teams (id)
                )
                """);
        execute(connection, """
                CREATE TABLE IF NOT EXISTS vulnerabilities (
                    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    scan_id BIGINT NOT NULL,
                    vulnerability_type VARCHAR(255) NOT NULL,
                    endpoint_url VARCHAR(500) NOT NULL,
                    parameter VARCHAR(255),
                    severity VARCHAR(255),
                    evidence TEXT,
                    source VARCHAR(50),
                    request_payload VARCHAR(1000),
                    response_snippet TEXT,
                    http_status INT,
                    evidence_timestamp DATETIME(6),
                    detected_at DATETIME(6)
                )
                """);
        execute(connection, """
                CREATE TABLE IF NOT EXISTS discovered_endpoints (
                    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    scan_id BIGINT NOT NULL,
                    target_id BIGINT NOT NULL,
                    url VARCHAR(1000) NOT NULL,
                    http_method VARCHAR(10) NOT NULL,
                    path VARCHAR(500),
                    content_type VARCHAR(100),
                    status_code INT,
                    depth INT,
                    source_url VARCHAR(1000),
                    discovery_type VARCHAR(50),
                    parameter_names VARCHAR(1000),
                    discovered_at DATETIME(6)
                )
                """);
        execute(connection, """
                CREATE TABLE IF NOT EXISTS ground_truth_test_cases (
                    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    test_case_id VARCHAR(255) NOT NULL UNIQUE,
                    target_id BIGINT,
                    target_name VARCHAR(255) NOT NULL,
                    vulnerability_type VARCHAR(255) NOT NULL,
                    endpoint VARCHAR(500),
                    http_method VARCHAR(10),
                    parameter VARCHAR(100),
                    expected_condition VARCHAR(255) NOT NULL,
                    expected_vulnerable BIT,
                    actual_result VARCHAR(255),
                    verification_status VARCHAR(255),
                    classification VARCHAR(255) NOT NULL,
                    description VARCHAR(1000),
                    benchmark_suite VARCHAR(50),
                    category VARCHAR(50),
                    expected_detection_mechanism VARCHAR(100),
                    enabled BIT
                )
                """);

        addColumns(connection, "targets",
                "name VARCHAR(255) NOT NULL DEFAULT ''",
                "url VARCHAR(500) NOT NULL DEFAULT ''",
                "environment VARCHAR(255) NOT NULL DEFAULT ''",
                "status VARCHAR(255) NOT NULL DEFAULT ''",
                "target_type VARCHAR(255)",
                "enabled BIT",
                "default_suite VARCHAR(255)",
                "created_at DATETIME(6)");
        addColumns(connection, "scans",
                "scan_name VARCHAR(255) NOT NULL DEFAULT ''",
                "status VARCHAR(255) NOT NULL DEFAULT ''",
                "authorized_scope BIT NOT NULL DEFAULT 0",
                "start_time DATETIME(6)",
                "end_time DATETIME(6)",
                "execution_time_ms BIGINT",
                "total_vulnerabilities_found INT",
                "sqli_count INT",
                "xss_count INT",
                "pages_discovered INT",
                "endpoints_discovered_count INT",
                "parameters_discovered_count INT",
                "zap_scan_id BIGINT",
                "zap_execution_time_ms BIGINT",
                "zap_execution_status VARCHAR(255)",
                "benchmark_execution_time_ms BIGINT",
                "total_workflow_duration_ms BIGINT",
                "access_control_duration_ms BIGINT",
                "access_control_assessment_json TEXT");
        addColumns(connection, "benchmark_runs",
                "custom_scan_id BIGINT",
                "zap_scan_id BIGINT",
                "started_at DATETIME(6)",
                "completed_at DATETIME(6)",
                "custom_duration_ms BIGINT",
                "zap_duration_ms BIGINT",
                "status VARCHAR(50) NOT NULL DEFAULT 'COMPLETED'",
                "benchmark_suite VARCHAR(50)",
                "target_name VARCHAR(100)",
                "zap_status VARCHAR(50)",
                "zap_message VARCHAR(500)",
                "custom_tp BIGINT",
                "custom_fp BIGINT",
                "custom_fn BIGINT",
                "custom_tn BIGINT",
                "custom_precision DOUBLE",
                "custom_recall DOUBLE",
                "customf1 DOUBLE",
                "custom_fpr DOUBLE",
                "zap_tp BIGINT",
                "zap_fp BIGINT",
                "zap_fn BIGINT",
                "zap_tn BIGINT",
                "zap_precision DOUBLE",
                "zap_recall DOUBLE",
                "zapf1 DOUBLE",
                "zap_fpr DOUBLE");
    }

    private static void addColumns(Connection connection, String table, String... definitions) throws Exception {
        for (String definition : definitions) {
            String column = definition.substring(0, definition.indexOf(' '));
            if (!columnExists(connection, table, column)) {
                execute(connection, "ALTER TABLE " + table + " ADD COLUMN " + definition);
            }
        }
    }

    private static boolean columnExists(Connection connection, String table, String column) throws Exception {
        DatabaseMetaData metadata = connection.getMetaData();
        try (ResultSet columns = metadata.getColumns(connection.getCatalog(), null, null, null)) {
            while (columns.next()) {
                if (table.equalsIgnoreCase(columns.getString("TABLE_NAME"))
                        && column.equalsIgnoreCase(columns.getString("COLUMN_NAME"))) {
                    return true;
                }
            }
        }
        return false;
    }

    private static void execute(Connection connection, String sql) throws Exception {
        try (Statement statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }
}
