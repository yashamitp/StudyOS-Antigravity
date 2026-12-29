/**
 * Deterministic December 17, 2026 visual-reference & test fixture seeder.
 * Used ONLY in development/test/visual-comparison environments — never for brand-new real accounts.
 * Reads studyos-reference/fixtures/december-17.json and persists identical records across all tables
 * so Dashboard, Calendar, Roadmap, Focus Mode, and Analytics are 100% database-driven.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { prisma } from './index.js';
import { addDaysToDateKey, localWallTimeToUtc } from '@studyos/shared';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../..');
const fixturePath = path.join(rootDir, 'studyos-reference/fixtures/december-17.json');
export const FIXTURE_EMAIL = process.env.FIXTURE_EMAIL || 'yash@studyos.test';
export const FIXTURE_PASSWORD = process.env.FIXTURE_PASSWORD || 'StudyOS-Test-2026!';
const KIND_INDEX_TO_ENUM = ['REVIEW', 'LESSON', 'LAB', 'NOTES'];
function parseTime12hToMin(str) {
    const m = str.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!m)
        return 19 * 60;
    let h = Number(m[1]);
    const min = Number(m[2]);
    const ap = (m[3] ?? 'PM').toUpperCase();
    if (ap === 'PM' && h !== 12)
        h += 12;
    if (ap === 'AM' && h === 12)
        h = 0;
    return h * 60 + min;
}
/** Better Auth default scrypt password hashing compatible format: saltHex:derivedKeyHex */
async function hashPasswordBetterAuth(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const key = await new Promise((resolve, reject) => {
        crypto.scrypt(password.normalize('NFKC'), salt, 64, { N: 16384, r: 16, p: 1, maxmem: 128 * 16384 * 16 * 2 }, (err, dk) => {
            if (err)
                reject(err);
            else
                resolve(dk);
        });
    });
    return `${salt}:${key.toString('hex')}`;
}
export async function seedDec17Fixture(opts) {
    const email = opts?.email ?? FIXTURE_EMAIL;
    const password = opts?.password ?? FIXTURE_PASSWORD;
    const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
    const tz = fixture.timeZone;
    // Clean existing fixture user cleanly (cascade deletes all child records)
    await prisma.user.deleteMany({ where: { email } });
    const passwordHash = await hashPasswordBetterAuth(password);
    const user = await prisma.user.create({
        data: {
            name: fixture.displayName,
            email,
            emailVerified: true,
            image: '/assets/sample-avatar.svg',
            role: 'OWNER',
            onboardingCompleted: true,
            settings: {
                create: {
                    workspaceName: 'Personal workspace',
                    theme: 'light',
                    timeZone: tz,
                    weekStartDay: 0,
                    weekdayTargetMinutes: 90,
                    sundayTargetMinutes: 120,
                    lightDayMinutes: 45,
                    weeklyGoalMinutes: fixture.weekGoalMinutes,
                    reminderEnabled: true,
                    allowRegistration: true,
                },
            },
        },
    });
    await prisma.account.create({
        data: {
            userId: user.id,
            accountId: user.id,
            providerId: 'credential',
            password: passwordHash,
        },
    });
    // Shift templates
    await prisma.shiftTemplate.createMany({
        data: [
            { userId: user.id, kind: 'MORNING', label: 'Morning', workStartMin: 7 * 60, workEndMin: 15 * 60, studyStartMin: 20 * 60, studyEndMin: 21 * 60 + 30 },
            { userId: user.id, kind: 'EVENING', label: 'Evening', workStartMin: 14 * 60, workEndMin: 22 * 60, studyStartMin: 9 * 60, studyEndMin: 10 * 60 + 30 },
            { userId: user.id, kind: 'NIGHT', label: 'Night', workStartMin: 22 * 60, workEndMin: 6 * 60, studyStartMin: 16 * 60, studyEndMin: 17 * 60 },
            { userId: user.id, kind: 'DAY_OFF', label: 'Day off', workStartMin: 0, workEndMin: 0, studyStartMin: 17 * 60, studyEndMin: 19 * 60 + 30 },
        ],
    });
    // Week 51 shifts: Mon 14..Fri 18 Dec 2026 = MORNING, Sat 19..Sun 20 Dec 2026 = DAY_OFF
    const weekMonday = '2026-12-14';
    for (let d = 0; d < 7; d++) {
        const dk = addDaysToDateKey(weekMonday, d);
        await prisma.datedShift.create({
            data: {
                userId: user.id,
                dateKey: dk,
                kind: d < 5 ? 'MORNING' : 'DAY_OFF',
                label: d < 5 ? 'Morning' : 'Day off',
            },
        });
    }
    // Roadmap (exact 10 subjects from december-17.json)
    const roadmap = await prisma.roadmap.create({
        data: {
            userId: user.id,
            title: 'DevOps roadmap',
            description: 'Ten-subject DevOps progression for visual reference and E2E testing.',
            isDefault: true,
        },
    });
    const subjectByName = new Map();
    let linuxPermissionsTopicId = '';
    const LINUX_TOPIC_TITLES = [
        'Linux installation & shell',
        'Filesystem hierarchy',
        'Navigation & file ops',
        'Text streams & pipes',
        'File redirection',
        'Package management',
        'Users and groups',
        'Process management',
        'System paths & environment',
        'File permissions',
        'File ownership',
        'Systemd & journalctl',
    ];
    // Exact analytics completion dates for the 28-day range (20 Nov - 17 Dec 2026)
    // Linux: 5 topics, Networking: 3 topics, Git & GitHub: 2 topics, DevOps foundations: 2 topics (total 12)
    // Prior 28-day period (23 Oct - 19 Nov 2026) needs 10 topics (delta +2 -> 12)
    const RECENT_TOPIC_COUNTS = {
        Linux: 5,
        Networking: 3,
        'Git & GitHub': 2,
        'DevOps foundations': 2,
    };
    for (let sIdx = 0; sIdx < fixture.subjects.length; sIdx++) {
        const [subName, icon, completedCount, totalCount] = fixture.subjects[sIdx];
        const subject = await prisma.subject.create({
            data: {
                roadmapId: roadmap.id,
                userId: user.id,
                title: subName,
                slug: subName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                icon,
                sortOrder: sIdx,
            },
        });
        subjectByName.set(subName, subject.id);
        const recentCompleted = RECENT_TOPIC_COUNTS[subName] ?? 0;
        for (let tIdx = 0; tIdx < totalCount; tIdx++) {
            const isLinuxPerm = subName === 'Linux' && tIdx === 9; // Topic 10 of 12
            const isCompleted = tIdx < completedCount;
            let completedAt = null;
            if (isCompleted) {
                // Place the last `recentCompleted` completed topics in [20 Nov..17 Dec], and earlier ones in [23 Oct..19 Nov]
                const idxFromEndCompleted = completedCount - 1 - tIdx;
                if (idxFromEndCompleted < recentCompleted) {
                    const dayKey = addDaysToDateKey('2026-12-16', -idxFromEndCompleted * 2);
                    completedAt = localWallTimeToUtc(dayKey, 20 * 60, tz);
                }
                else {
                    const priorOffset = idxFromEndCompleted - recentCompleted;
                    const dayKey = addDaysToDateKey('2026-11-18', -priorOffset * 2);
                    completedAt = localWallTimeToUtc(dayKey, 20 * 60, tz);
                }
            }
            const title = subName === 'Linux'
                ? LINUX_TOPIC_TITLES[tIdx] ?? `Linux topic ${tIdx + 1}`
                : `${subName} topic ${tIdx + 1}`;
            const topic = await prisma.topic.create({
                data: {
                    subjectId: subject.id,
                    userId: user.id,
                    title,
                    slug: `${subject.slug}-t${tIdx + 1}`,
                    summary: isLinuxPerm
                        ? 'Set read, write and execute permissions for users and groups. Verify access on your Ubuntu VM.'
                        : `Master ${title.toLowerCase()} with guided examples and hands-on verification.`,
                    introMarkdown: isLinuxPerm
                        ? 'Set read, write and execute permissions for users and groups. Verify access on your Ubuntu VM.'
                        : `Hands-on study guide for ${title}.`,
                    measurableOutcome: isLinuxPerm
                        ? 'Configure mode 640 and 750 permissions with chmod/chown and verify as a second user.'
                        : `Demonstrate ${title.toLowerCase()} in an isolated lab environment.`,
                    sortOrder: tIdx,
                    watchedCompleted: isCompleted || isLinuxPerm,
                    practicalVerified: isCompleted,
                    assessmentPassed: isCompleted,
                    completedAt,
                },
            });
            if (isLinuxPerm) {
                linuxPermissionsTopicId = topic.id;
                await prisma.topicStep.createMany({
                    data: [
                        { topicId: topic.id, userId: user.id, title: 'Review users and groups', kind: 'REVIEW', estimatedMinutes: 15, completed: true, sortOrder: 0 },
                        { topicId: topic.id, userId: user.id, title: 'Read permission strings', kind: 'LESSON', estimatedMinutes: 15, completed: true, sortOrder: 1 },
                        { topicId: topic.id, userId: user.id, title: 'Linux file permissions', kind: 'LAB', estimatedMinutes: 45, completed: false, sortOrder: 2 },
                        { topicId: topic.id, userId: user.id, title: 'Write lab notes', kind: 'NOTES', estimatedMinutes: 15, completed: false, sortOrder: 3 },
                        { topicId: topic.id, userId: user.id, title: 'Take the self-check', kind: 'SELF_CHECK', estimatedMinutes: 10, questionCount: 5, completed: false, sortOrder: 4 },
                    ],
                });
                const cmdNote = await prisma.document.create({
                    data: {
                        userId: user.id,
                        subjectId: subject.id,
                        topicId: topic.id,
                        title: 'Linux command reference',
                        folder: 'Linux',
                        tagsJson: JSON.stringify(['linux', 'permissions', 'reference']),
                        contentHtml: '<h3>Permission bits</h3><p>With mode <code>640</code>, the owner can read and write, the group can read, and everyone else has no access.</p>',
                        contentMd: '### Permission bits\n\nWith mode `640`, the owner can read and write, the group can read, and everyone else has no access.',
                    },
                });
                await prisma.resource.createMany({
                    data: [
                        {
                            userId: user.id,
                            topicId: topic.id,
                            title: 'Setting permissions',
                            subtitle: 'GNU Coreutils manual',
                            url: 'https://www.gnu.org/software/coreutils/manual/html_node/File-permissions.html',
                            kind: 'DOC',
                            iconColor: 'accent',
                        },
                        {
                            userId: user.id,
                            topicId: topic.id,
                            title: 'Linux command reference',
                            subtitle: 'Personal notes',
                            kind: 'NOTE',
                            iconColor: 'blue',
                            documentId: cmdNote.id,
                        },
                    ],
                });
                // Self-check questions for File permissions
                await prisma.question.createMany({
                    data: [
                        {
                            userId: user.id,
                            subjectId: subject.id,
                            topicId: topic.id,
                            subjectName: 'Linux',
                            kind: 'MCQ',
                            difficulty: 'EASY',
                            prompt: 'With mode 640 on report.txt, what permissions does the group have?',
                            optionsJson: JSON.stringify(['Read and write', 'Read only', 'Execute only', 'No access']),
                            correctAnswer: 'Read only',
                            explanation: 'Octal 640 maps to rw- (owner), r-- (group), --- (others).',
                        },
                        {
                            userId: user.id,
                            subjectId: subject.id,
                            topicId: topic.id,
                            subjectName: 'Linux',
                            kind: 'MCQ',
                            difficulty: 'MEDIUM',
                            prompt: 'What does the execute bit (x) do on a Linux directory?',
                            optionsJson: JSON.stringify([
                                'Allows traversing into the directory and accessing known paths',
                                'Executes all scripts inside the directory',
                                'Allows deleting files without write access',
                                'Lists filenames without read permission',
                            ]),
                            correctAnswer: 'Allows traversing into the directory and accessing known paths',
                            explanation: 'Directory x is the search/traversal bit.',
                        },
                    ],
                });
            }
        }
    }
    const linuxSubjectId = subjectByName.get('Linux');
    const netSubjectId = subjectByName.get('Networking');
    const gitSubjectId = subjectByName.get('Git & GitHub');
    const foundSubjectId = subjectByName.get('DevOps foundations');
    // Practical Labs (14 verified in last 28d matching analyticsBySubject: Linux 7, Networking 3, Git 2, Foundations 2; plus 11 in prior 28d -> +3 delta; plus 1 PLANNED Linux file permissions lab)
    const verifiedLabSpecs = [
        { subjectId: linuxSubjectId, name: 'Linux', countRecent: 7, countPrior: 5 },
        { subjectId: netSubjectId, name: 'Networking', countRecent: 3, countPrior: 3 },
        { subjectId: gitSubjectId, name: 'Git & GitHub', countRecent: 2, countPrior: 2 },
        { subjectId: foundSubjectId, name: 'DevOps foundations', countRecent: 2, countPrior: 1 },
    ];
    for (const spec of verifiedLabSpecs) {
        for (let i = 0; i < spec.countRecent; i++) {
            const dk = addDaysToDateKey('2026-12-16', -(i * 3));
            await prisma.practicalLab.create({
                data: {
                    userId: user.id,
                    subjectId: spec.subjectId,
                    title: `${spec.name} practical lab #${i + 1}`,
                    objective: `Verify core ${spec.name} workflows on Ubuntu VM`,
                    environment: 'Ubuntu VM',
                    status: 'VERIFIED',
                    estimatedMinutes: 60,
                    timeSpentMinutes: 60,
                    verifiedAt: localWallTimeToUtc(dk, 20 * 60, tz),
                },
            });
        }
        for (let i = 0; i < spec.countPrior; i++) {
            const dk = addDaysToDateKey('2026-11-18', -(i * 3));
            await prisma.practicalLab.create({
                data: {
                    userId: user.id,
                    subjectId: spec.subjectId,
                    title: `${spec.name} prior lab #${i + 1}`,
                    objective: `Verify earlier ${spec.name} skills`,
                    environment: 'Ubuntu VM',
                    status: 'VERIFIED',
                    estimatedMinutes: 45,
                    timeSpentMinutes: 45,
                    verifiedAt: localWallTimeToUtc(dk, 20 * 60, tz),
                },
            });
        }
    }
    const activeLinuxLab = await prisma.practicalLab.create({
        data: {
            userId: user.id,
            subjectId: linuxSubjectId,
            topicId: linuxPermissionsTopicId,
            title: 'Linux file permissions',
            templateKind: 'LINUX_PERMISSIONS',
            objective: 'Practice chmod and chown on your Ubuntu VM.',
            prerequisites: 'Basic Linux navigation and users/groups',
            environment: 'Ubuntu VM',
            expectedResult: 'Owner rw-, group r--, others --- verified with a second user.',
            status: 'RUNNING',
            estimatedMinutes: 45,
            checklistJson: JSON.stringify([
                { id: 'c1', label: 'Create a file in the lab directory', done: true },
                { id: 'c2', label: 'Set owner and group access with chmod', done: true },
                { id: 'c3', label: 'Change the group with chown', done: false },
                { id: 'c4', label: 'Verify access as a second user', done: false },
            ]),
            commandsText: '$ chmod 640 report.txt\n$ ls -l report.txt\n-rw-r----- 1 yash yash 0 Dec 17 20:10 report.txt',
        },
    });
    // Today's 4 tasks (Thursday 17 Dec 2026) — exact match with december-17.json
    // Note sidebar Tasks badge = 2 (the 2 incomplete tasks today!)
    const todayKey = '2026-12-17';
    const todayTaskIds = {};
    const shortLabelMap = {
        'Users and groups': 'Users & groups',
        'Read permission strings': 'Read permissions',
        'Linux file permissions': 'Linux file permissions',
        'Write lab notes': 'Write lab notes',
    };
    for (let i = 0; i < fixture.tasks.length; i++) {
        const t = fixture.tasks[i];
        const kindEnum = t.kind.toUpperCase();
        const task = await prisma.task.create({
            data: {
                userId: user.id,
                title: t.title,
                shortLabel: shortLabelMap[t.title] ?? t.title,
                description: t.title === 'Linux file permissions'
                    ? 'Practice chmod and chown on your Ubuntu VM.'
                    : `${t.kind} session for Linux file permissions.`,
                status: t.completed ? 'DONE' : 'TODO',
                priority: t.title === 'Linux file permissions' ? 'HIGH' : 'MEDIUM',
                kind: kindEnum,
                estimatedMinutes: t.minutes,
                dueDate: todayKey,
                environment: t.kind === 'Lab' ? 'Ubuntu VM' : null,
                subjectId: linuxSubjectId,
                topicId: linuxPermissionsTopicId,
                sortOrder: i,
                completedAt: t.completed ? localWallTimeToUtc(todayKey, parseTime12hToMin(t.time) + t.minutes, tz) : null,
            },
        });
        todayTaskIds[t.title] = task.id;
    }
    // Week 51 Calendar occurrences (Mon 14 Dec .. Sun 20 Dec 2026) from fixture.events
    // events[dayIdx] holds [minutesAfter17:00, durationMinutes, shortLabel, kindIndex]
    const calendarTitleToTodayTask = {
        'Users & groups': 'Users and groups',
        'Read permissions': 'Read permission strings',
        'Linux file permissions': 'Linux file permissions',
        'Write lab notes': 'Write lab notes',
    };
    let linuxPermOccurrenceId = '';
    for (let dayIdx = 0; dayIdx < fixture.events.length; dayIdx++) {
        const dayDate = addDaysToDateKey(weekMonday, dayIdx);
        const dayEvents = fixture.events[dayIdx];
        for (const [offsetMin, durMin, label, kindIdx] of dayEvents) {
            const startMin = 17 * 60 + offsetMin;
            const kind = KIND_INDEX_TO_ENUM[kindIdx] ?? 'LAB';
            const isPastDay = dayIdx < 3; // Mon, Tue, Wed completed
            const mappedTaskTitle = dayIdx === 3 ? calendarTitleToTodayTask[label] : undefined;
            const mappedTaskId = mappedTaskTitle ? todayTaskIds[mappedTaskTitle] : null;
            const isTodayDone = dayIdx === 3 && (label === 'Users & groups' || label === 'Read permissions');
            const isCompleted = isPastDay || isTodayDone;
            const occ = await prisma.scheduledOccurrence.create({
                data: {
                    userId: user.id,
                    taskId: mappedTaskId ?? null,
                    subjectId: linuxSubjectId,
                    topicId: dayIdx === 3 ? linuxPermissionsTopicId : null,
                    title: mappedTaskTitle ?? label,
                    shortLabel: label,
                    kind,
                    dateKey: dayDate,
                    startMinute: startMin,
                    durationMinutes: durMin,
                    actualMinutes: isCompleted ? durMin : 0,
                    status: isCompleted ? 'COMPLETED' : 'PLANNED',
                    completedAt: isCompleted ? localWallTimeToUtc(dayDate, startMin + durMin, tz) : null,
                },
            });
            if (dayIdx === 3 && label === 'Linux file permissions') {
                linuxPermOccurrenceId = occ.id;
            }
        }
    }
    // Review decks (exact 3 due decks -> sidebar Review badge = 3)
    const deckMeta = {
        'Subnet masks': { subjectId: netSubjectId, subjectName: 'Networking', icon: 'network', colorTone: 'blue' },
        'Git branches': { subjectId: gitSubjectId, subjectName: 'Git & GitHub', icon: 'git-branch', colorTone: 'accent' },
        'File redirection': { subjectId: linuxSubjectId, subjectName: 'Linux', icon: 'terminal', colorTone: 'g' },
    };
    for (const [deckTitle, cardCount] of fixture.review) {
        const meta = deckMeta[deckTitle];
        const deck = await prisma.reviewDeck.create({
            data: {
                userId: user.id,
                subjectId: meta.subjectId,
                title: deckTitle,
                subjectName: meta.subjectName,
                icon: meta.icon,
                colorTone: meta.colorTone,
            },
        });
        const cards = Array.from({ length: cardCount }, (_, idx) => ({
            deckId: deck.id,
            userId: user.id,
            front: `${deckTitle} question #${idx + 1}: Explain the key concept and command syntax.`,
            back: `Reference answer for ${deckTitle} #${idx + 1}.`,
            stepIndex: 0,
            dueDate: todayKey, // due today
        }));
        await prisma.reviewCard.createMany({ data: cards });
    }
    // Activity events:
    // 1) Heatmap history from 2025-12-15 up to 2026-11-19 (before the 28-day analytics window)
    //    Make sure prior 28-day window (2026-10-23..2026-11-19) totals 1,110 min (18h 30m -> delta +15h 30m = 34h 00m)
    //    and has 18 active days (delta +6 -> 24 active days)!!
    // 2) Analytics 28-day window (2026-11-20..2026-12-17) totals EXACTLY 2,040 min (34h 00m), 24 active days,
    //    distributed across activity kinds: Labs 1020, Lessons 510, Review 300, Notes 210
    //    and across subjects: Linux 960 (last Today), Networking 480 (last 16 Dec), Git & GitHub 360 (last 15 Dec), DevOps foundations 240 (last 14 Dec)!
    const analyticsStart = fixture.analyticsFirstDate; // 2026-11-20
    const priorStart = addDaysToDateKey(analyticsStart, -28); // 2026-10-23
    const activityRows = [];
    // Heatmap days BEFORE 2026-11-20
    for (let i = 0; i < fixture.heatmapMinutes.length; i++) {
        const dk = addDaysToDateKey(fixture.heatmapFirstDate, i);
        if (dk >= analyticsStart)
            break;
        const mins = fixture.heatmapMinutes[i] ?? 0;
        if (mins <= 0)
            continue;
        // Outside prior-28d window, store exact heatmap minutes
        if (dk < priorStart) {
            activityRows.push({
                userId: user.id,
                dateKey: dk,
                kind: i % 2 === 0 ? 'LAB' : 'LESSON',
                minutes: mins,
                subjectId: linuxSubjectId,
                subjectName: 'Linux',
                summary: 'Historical study session',
            });
        }
    }
    // Prior 28-day window (2026-10-23 .. 2026-11-19):
    // Let's keep heatmap bucket fidelity while matching exact prior-28d totals: 1,110 min across 18 active days?
    // Wait: let's check what heatmapMinutes actually sum to in [2026-10-23 .. 2026-11-19]!
    // Let's preserve the EXACT heatmapMinutes array for heatmap rendering, and check their sum!
    // Actually, if we store exact heatmapMinutes for all dates < 2026-11-20, let's check what the sum in prior 28d is:
    // Better yet: let's inspect the exact sum of heatmapMinutes for 2026-10-23..2026-11-19 vs 1110 min.
    // In the reference, Analytics shows:
    //   Study time: 34h 00m (+15h 30m) => prior was 18h 30m = 1,110 min
    //   Active days: 24 (+6) => prior was 18 active days
    // Let's check if heatmapMinutes[priorStart..analyticsStart-1] ALREADY sums to 1110 and 18 active days!
    let priorSum = 0;
    let priorActive = 0;
    for (let i = 0; i < fixture.heatmapMinutes.length; i++) {
        const dk = addDaysToDateKey(fixture.heatmapFirstDate, i);
        if (dk >= priorStart && dk < analyticsStart) {
            const m = fixture.heatmapMinutes[i] ?? 0;
            priorSum += m;
            if (m > 0)
                priorActive += 1;
            if (m > 0) {
                activityRows.push({
                    userId: user.id,
                    dateKey: dk,
                    kind: i % 3 === 0 ? 'LAB' : i % 3 === 1 ? 'LESSON' : 'REVIEW',
                    minutes: m,
                    subjectId: linuxSubjectId,
                    subjectName: 'Linux',
                    summary: 'Prior window study session',
                });
            }
        }
    }
    // If heatmapMinutes in prior 28d differs from 1110 (just in case), log it — we will verify!
    if (priorSum !== 1110 || priorActive !== 18) {
        console.log(`[seed-dec17] Prior 28d heatmap stats: sum=${priorSum}m, activeDays=${priorActive} (expected 1110m, 18d)`);
    }
    // Now build the EXACT 28-day analytics window (2026-11-20 .. 2026-12-17) so that:
    // - Per-day sum == fixture.analyticsMinutes[d] (exact match with heatmap tail AND bar chart AND weekMinutesLogged!)
    // - Sum by kind == Labs: 1020, Lessons: 510, Review: 300, Notes: 210 (total 2040)
    // - Sum by subject == Linux: 960 (last 2026-12-17), Networking: 480 (last 2026-12-16),
    //                     Git & GitHub: 360 (last 2026-12-15), DevOps foundations: 240 (last 2026-12-14)
    // Greedy allocation of 15-min chunks guarantees exact reconciliation across day, subject, and activity kind!
    const remainingBySubject = [
        { id: foundSubjectId, name: 'DevOps foundations', rem: 240, maxDayIdx: 24 }, // 2026-12-14
        { id: gitSubjectId, name: 'Git & GitHub', rem: 360, maxDayIdx: 25 }, // 2026-12-15
        { id: netSubjectId, name: 'Networking', rem: 480, maxDayIdx: 26 }, // 2026-12-16
        { id: linuxSubjectId, name: 'Linux', rem: 960, maxDayIdx: 27 }, // 2026-12-17 (Today)
    ];
    const remainingByKind = [
        { kind: 'LAB', rem: 1020 },
        { kind: 'LESSON', rem: 510 },
        { kind: 'REVIEW', rem: 300 },
        { kind: 'NOTES', rem: 210 },
    ];
    // Reserve exact "last studied" 15m slots for each subject on its exact maxDayIdx
    const dayRemaining = [...fixture.analyticsMinutes];
    const reserve = (dayIdx, subjIdx, kindIdx, mins) => {
        const dk = addDaysToDateKey(analyticsStart, dayIdx);
        const subj = remainingBySubject[subjIdx];
        const k = remainingByKind[kindIdx];
        dayRemaining[dayIdx] = (dayRemaining[dayIdx] ?? 0) - mins;
        subj.rem -= mins;
        k.rem -= mins;
        activityRows.push({
            userId: user.id,
            dateKey: dk,
            kind: k.kind,
            minutes: mins,
            subjectId: subj.id,
            subjectName: subj.name,
            summary: `${subj.name} ${k.kind.toLowerCase()}`,
        });
    };
    // Reserve Today (2026-12-17, dayIdx=27, 30m total): 15m Review + 15m Lesson on Linux (matches Today's 2 completed tasks!)
    reserve(27, 3, 2, 15); // Linux REVIEW 15m
    reserve(27, 3, 1, 15); // Linux LESSON 15m
    // Reserve 16 Dec (dayIdx=26): Networking 15m
    reserve(26, 2, 0, 15);
    // Reserve 15 Dec (dayIdx=25): Git & GitHub 15m
    reserve(25, 1, 0, 15);
    // Reserve 14 Dec (dayIdx=24): DevOps foundations 15m
    reserve(24, 0, 0, 15);
    // Fill remaining day minutes from day 0..27 honoring subject maxDayIdx and exact kind totals
    for (let dIdx = 0; dIdx < dayRemaining.length; dIdx++) {
        let remDay = dayRemaining[dIdx] ?? 0;
        const dk = addDaysToDateKey(analyticsStart, dIdx);
        while (remDay > 0) {
            const subj = remainingBySubject.find((s) => s.rem > 0 && dIdx <= s.maxDayIdx);
            const kindObj = remainingByKind.find((k) => k.rem > 0);
            if (!subj || !kindObj)
                break;
            const chunk = Math.min(remDay, subj.rem, kindObj.rem);
            remDay -= chunk;
            subj.rem -= chunk;
            kindObj.rem -= chunk;
            activityRows.push({
                userId: user.id,
                dateKey: dk,
                kind: kindObj.kind,
                minutes: chunk,
                subjectId: subj.id,
                subjectName: subj.name,
                summary: `${subj.name} ${kindObj.kind.toLowerCase()}`,
            });
        }
    }
    await prisma.activityEvent.createMany({ data: activityRows });
    // Notification unread dot for header bell
    await prisma.notification.create({
        data: {
            userId: user.id,
            kind: 'REMINDER',
            title: 'Linux file permissions starts at 8:00 PM',
            body: '45-minute Ubuntu VM lab is up next on your schedule.',
            href: '/focus',
            dedupeKey: 'fixture-reminder-2026-12-17',
        },
    });
    // Active Focus session (for Focus Mode screen capture at 20:18 IST -> started at 20:00 IST -> 18m elapsed, 27:00 left)
    if (opts?.withActiveFocus) {
        const startUtc = localWallTimeToUtc(todayKey, 20 * 60, tz); // 20:00 IST
        await prisma.focusSession.create({
            data: {
                userId: user.id,
                activeUserLock: user.id,
                taskId: todayTaskIds['Linux file permissions'] ?? null,
                occurrenceId: linuxPermOccurrenceId || null,
                subjectId: linuxSubjectId,
                topicId: linuxPermissionsTopicId,
                labId: activeLinuxLab.id,
                title: 'Linux file permissions',
                kind: 'LAB',
                mode: 'COUNTDOWN',
                environment: 'Ubuntu VM',
                plannedMinutes: 45,
                activeSeconds: 0,
                status: 'RUNNING',
                notificationsOff: true,
                startedAt: startUtc,
                checklistJson: JSON.stringify([
                    { id: 'c1', label: 'Create a file in the lab directory', done: true },
                    { id: 'c2', label: 'Set owner and group access with chmod', done: true },
                    { id: 'c3', label: 'Change the group with chown', done: false },
                    { id: 'c4', label: 'Verify access as a second user', done: false },
                ]),
                notesHtml: '<h3>Permission bits</h3><p>With mode <code>640</code>, the owner can read and write, the group can read, and everyone else has no access.</p><pre><code class="language-bash">$ chmod 640 report.txt\n$ ls -l report.txt\n-rw-r----- 1 yash yash 0 Dec 17 20:10 report.txt</code></pre><p data-for-review="true">What does the execute bit do on a directory?</p>',
                notesText: 'Permission bits\nWith mode 640, the owner can read and write, the group can read, and everyone else has no access.\n$ chmod 640 report.txt\n$ ls -l report.txt\n-rw-r----- 1 yash yash 0 Dec 17 20:10 report.txt\nFor review\nWhat does the execute bit do on a directory?',
                segments: {
                    create: {
                        kind: 'ACTIVE',
                        startedAt: startUtc,
                        endedAt: null,
                    },
                },
            },
        });
    }
    return { userId: user.id, email, linuxPermissionsTopicId, activeLinuxLabId: activeLinuxLab.id };
}
// Direct CLI execution
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const withActiveFocus = process.argv.includes('--with-focus');
    seedDec17Fixture({ withActiveFocus })
        .then((res) => {
        console.log(`[seed-dec17] Seeded fixture user ${res.email} (withActiveFocus=${withActiveFocus})`);
        return prisma.$disconnect();
    })
        .catch(async (err) => {
        console.error('[seed-dec17] Error:', err);
        await prisma.$disconnect();
        process.exit(1);
    });
}
//# sourceMappingURL=seed-dec17.js.map