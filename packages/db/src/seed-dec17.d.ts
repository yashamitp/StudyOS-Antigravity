/**
 * Deterministic December 17, 2026 visual-reference & test fixture seeder.
 * Used ONLY in development/test/visual-comparison environments — never for brand-new real accounts.
 * Reads studyos-reference/fixtures/december-17.json and persists identical records across all tables
 * so Dashboard, Calendar, Roadmap, Focus Mode, and Analytics are 100% database-driven.
 */
import 'dotenv/config';
export declare const FIXTURE_EMAIL: string;
export declare const FIXTURE_PASSWORD: string;
export declare function seedDec17Fixture(opts?: {
    email?: string;
    password?: string;
    withActiveFocus?: boolean;
}): Promise<{
    userId: string;
    email: string;
    linuxPermissionsTopicId: string;
    activeLinuxLabId: string;
}>;
//# sourceMappingURL=seed-dec17.d.ts.map