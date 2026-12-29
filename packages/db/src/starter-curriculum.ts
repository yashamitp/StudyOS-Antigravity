import type { PrismaClient } from '@prisma/client';

export interface StarterTopicSpec {
  title: string;
  slug: string;
  summary: string;
  introMarkdown: string;
  measurableOutcome: string;
  workedExample: string;
  practiceExercise: string;
  expectedResult: string;
  troubleshootingHint: string;
  reviewPrompt: string;
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  estimatedMinutes: number;
  isOptional?: boolean;
  steps: Array<{
    title: string;
    kind: 'REVIEW' | 'LESSON' | 'LAB' | 'NOTES' | 'SELF_CHECK';
    estimatedMinutes: number;
    questionCount?: number;
    required?: boolean;
  }>;
  resources: Array<{
    title: string;
    subtitle: string;
    url: string;
    kind: 'DOC' | 'VIDEO' | 'ARTICLE' | 'BOOKMARK';
    iconColor: 'accent' | 'blue' | 'g' | 'gold';
  }>;
  questions: Array<{
    kind: 'MCQ' | 'WRITTEN' | 'SCENARIO' | 'TROUBLESHOOTING';
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    rubric?: string;
  }>;
}

export interface StarterSubjectSpec {
  title: string;
  slug: string;
  icon: string;
  section: string;
  description: string;
  isOptional?: boolean;
  topics: StarterTopicSpec[];
}

interface CompactTopicInput {
  slug: string;
  title: string;
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  estimatedMinutes: number;
  summary: string;
  outcome: string;
  workedExample: string;
  practiceExercise: string;
  expectedResult: string;
  troubleshootingHint: string;
  reviewPrompt: string;
  docTitle: string;
  docUrl: string;
  gfgTitle: string;
  gfgUrl: string;
  questions: Array<{
    kind?: 'MCQ' | 'WRITTEN' | 'SCENARIO' | 'TROUBLESHOOTING';
    difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
    prompt: string;
    options?: string[];
    correctAnswer: string;
    explanation: string;
    rubric?: string;
  }>;
  isOptional?: boolean;
}

function makeTopic(subjectName: string, spec: CompactTopicInput): StarterTopicSpec {
  const defaultDiff: 'EASY' | 'MEDIUM' | 'HARD' =
    spec.difficulty === 'BEGINNER' ? 'EASY' : spec.difficulty === 'INTERMEDIATE' ? 'MEDIUM' : 'HARD';

  return {
    title: spec.title,
    slug: spec.slug,
    summary: spec.summary,
    introMarkdown: `### ${spec.title}\n\n${spec.summary}\n\n**Measurable outcome:** ${spec.outcome}`,
    measurableOutcome: spec.outcome,
    workedExample: spec.workedExample,
    practiceExercise: spec.practiceExercise,
    expectedResult: spec.expectedResult,
    troubleshootingHint: spec.troubleshootingHint,
    reviewPrompt: spec.reviewPrompt,
    difficulty: spec.difficulty,
    estimatedMinutes: spec.estimatedMinutes,
    isOptional: spec.isOptional ?? false,
    steps: [
      { title: `Review prerequisites for ${spec.title.toLowerCase()}`, kind: 'REVIEW', estimatedMinutes: 15, required: true },
      { title: `Study ${spec.title.toLowerCase()} concepts`, kind: 'LESSON', estimatedMinutes: 20, required: true },
      { title: `${subjectName} lab: ${spec.title}`, kind: 'LAB', estimatedMinutes: 45, required: true },
      { title: 'Write lab notes & verification', kind: 'NOTES', estimatedMinutes: 15, required: true },
      { title: 'Take the self-check', kind: 'SELF_CHECK', estimatedMinutes: 10, questionCount: Math.max(3, spec.questions.length), required: true },
    ],
    resources: [
      {
        title: spec.docTitle,
        subtitle: `${subjectName} official documentation`,
        url: spec.docUrl,
        kind: 'DOC',
        iconColor: 'accent',
      },
      {
        title: spec.gfgTitle,
        subtitle: 'GeeksforGeeks tutorial',
        url: spec.gfgUrl,
        kind: 'ARTICLE',
        iconColor: 'g',
      },
    ],
    questions: spec.questions.map((q) => ({
      kind: q.kind ?? 'MCQ',
      difficulty: q.difficulty ?? defaultDiff,
      prompt: q.prompt,
      options: q.options ?? [],
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      rubric: q.rubric,
    })),
  };
}

/**
 * Complete DevOps Starter Roadmap (Section 7.D).
 * 16 subjects (15 core + 1 optional career/AI), 82 topics in foundations-first order.
 * Every topic includes official documentation + a related GeeksforGeeks tutorial link,
 * hands-on lab steps, and topic/strictness-tagged interview questions (EASY, MEDIUM, HARD).
 */
export const DEVOPS_STARTER_SUBJECTS: StarterSubjectSpec[] = [
  // =========================================================================
  // 1. DEVOPS FOUNDATIONS (5 topics)
  // =========================================================================
  {
    title: 'DevOps foundations',
    slug: 'devops-foundations',
    icon: 'Infinity',
    section: 'Foundations',
    description: 'Delivery lifecycle, SDLC, environments, deployment strategies, observability, and SRE basics.',
    topics: [
      makeTopic('DevOps foundations', {
        slug: 'sdlc-and-environments',
        title: 'SDLC & deployment environments',
        difficulty: 'BEGINNER',
        estimatedMinutes: 60,
        summary: 'Understand how code moves from local dev to staging and production with repeatable immutable artifacts.',
        outcome: 'Diagram the promotion flow and list three differences between dev, staging, and production.',
        workedExample: 'Build once -> tag immutable artifact v1.4.2 -> inject environment config via env vars -> promote across staging and prod.',
        practiceExercise: 'Write an environment comparison matrix for a 2-tier web app (dev, staging, prod) covering DB, secrets, TLS, and logging.',
        expectedResult: 'Clear checklist showing immutable build artifacts and isolated secret stores per environment.',
        troubleshootingHint: 'If staging behaves differently from prod, check config drift, OS versions, and hardcoded URLs.',
        reviewPrompt: 'Why should you promote the exact same build artifact rather than rebuilding per environment?',
        docTitle: 'The Twelve-Factor App: Build, release, run',
        docUrl: 'https://12factor.net/build-release-run',
        gfgTitle: 'DevOps Lifecycle — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/devops-lifecycle/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which practice prevents configuration drift between staging and production?',
            options: [
              'Rebuilding the binary from main directly on production',
              'Promoting the same immutable artifact with environment-specific configuration',
              'Editing config files manually over SSH after each deploy',
              'Sharing one database between staging and production',
            ],
            correctAnswer: 'Promoting the same immutable artifact with environment-specific configuration',
            explanation: 'Immutable artifacts guarantee the exact tested code is deployed while config varies safely per environment.',
          },
          {
            kind: 'SCENARIO',
            difficulty: 'MEDIUM',
            prompt: 'A release passed staging tests but crashed immediately in production due to a missing environment variable. How do you prevent this class of outage?',
            correctAnswer: 'Validate required environment schemas at startup, keep config templates in version control, and run smoke checks before shifting traffic.',
            explanation: 'Fail-fast startup validation plus pre-traffic readiness checks catch config gaps before users hit broken instances.',
            rubric: 'Mentions startup schema validation, config parity, and readiness/smoke gating.',
          },
        ],
      }),
      makeTopic('DevOps foundations', {
        slug: 'observability-basics',
        title: 'Logs, metrics, and traces',
        difficulty: 'BEGINNER',
        estimatedMinutes: 75,
        summary: 'Distinguish structured logs, time-series metrics, and distributed traces when diagnosing outages.',
        outcome: 'Map a slow HTTP 502 error to the right telemetry signal first.',
        workedExample: 'Alert fires on 5xx rate metric -> inspect reverse proxy access logs -> trace upstream timeout to slow DB query.',
        practiceExercise: 'Inspect local systemd journal logs (`journalctl -u ssh --since "1 hour ago"`) and extract status counts.',
        expectedResult: 'Filtered log entries with timestamps and severity levels.',
        troubleshootingHint: 'If journalctl shows empty output, verify your user is in the `systemd-journal` group.',
        reviewPrompt: 'When are metrics better than raw logs for alerting?',
        docTitle: 'OpenTelemetry Observability Primer',
        docUrl: 'https://opentelemetry.io/docs/concepts/observability-primer/',
        gfgTitle: 'What is Observability in DevOps — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/what-is-observability/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which signal is most efficient for alerting on a sudden spike in HTTP 500 error rate?',
            options: ['Time-series metrics', 'Full heap dumps', 'Source control commits', 'Manual SSH checks'],
            correctAnswer: 'Time-series metrics',
            explanation: 'Aggregated counters/rates are lightweight to query continuously and trigger threshold alerts rapidly.',
          },
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'HARD',
            prompt: 'p99 latency tripled across checkout, but average CPU and error rate look flat. Which telemetry view isolates the bottleneck fastest?',
            correctAnswer: 'Inspect distributed traces filtered to slow checkout spans (>p99) to see which downstream dependency or DB query stalled.',
            explanation: 'Averages hide tail latency; distributed traces show per-span timing across services for slow requests.',
            rubric: 'Distinguishes tail latency from averages and uses span breakdown in traces.',
          },
        ],
      }),
      makeTopic('DevOps foundations', {
        slug: 'devops-culture-dora',
        title: 'DevOps culture, CALMS & DORA metrics',
        difficulty: 'BEGINNER',
        estimatedMinutes: 60,
        summary: 'Measure software delivery health using the four DORA metrics without gaming velocity.',
        outcome: 'Define Deployment Frequency, Lead Time, Change Failure Rate, and MTTR with real examples.',
        workedExample: 'Small PRs merged daily -> Lead Time < 1 day, Change Failure Rate < 5%, automated rollback -> MTTR < 15 min.',
        practiceExercise: 'Compute Lead Time and Change Failure Rate from a sample 30-day deployment log.',
        expectedResult: 'Accurate DORA scorecard linking small batch sizes to lower failure rates.',
        troubleshootingHint: 'Never optimize Deployment Frequency at the expense of Change Failure Rate.',
        reviewPrompt: 'What are the four DORA metrics and how do they balance speed with stability?',
        docTitle: 'DORA Research: Four Keys Metrics',
        docUrl: 'https://dora.dev/guides/dora-metrics-four-keys/',
        gfgTitle: 'What is DevOps — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/what-is-devops/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which two DORA metrics measure operational stability rather than delivery throughput?',
            options: [
              'Change Failure Rate and Failed Deployment Recovery Time (MTTR)',
              'Lines of code and story points',
              'Deployment Frequency and Lead Time for Changes',
              'CPU utilization and disk IOPS',
            ],
            correctAnswer: 'Change Failure Rate and Failed Deployment Recovery Time (MTTR)',
            explanation: 'Throughput is tracked by Deployment Frequency & Lead Time; stability by CFR & Recovery Time.',
          },
        ],
      }),
      makeTopic('DevOps foundations', {
        slug: 'deployment-strategies',
        title: 'Blue-green, canary & rolling deployments',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Compare zero-downtime release strategies and pick the right rollout pattern for stateful vs stateless services.',
        outcome: 'Select an appropriate deployment strategy when a release includes an additive database schema migration.',
        workedExample: 'Expand-and-contract migration -> Canary 5% -> 25% -> 100% while monitoring error rate and latency.',
        practiceExercise: 'Design a rollback-safe release plan for renaming a database column with zero downtime.',
        expectedResult: 'Multi-step expand/backfill/switch/contract plan that tolerates old and new app versions simultaneously.',
        troubleshootingHint: 'If a schema change drops a column in the same deploy as code, rollback breaks the old code immediately.',
        reviewPrompt: 'Why does a canary release require backward-compatible database migrations?',
        docTitle: 'Kubernetes Deployments & Rollout Strategies',
        docUrl: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/',
        gfgTitle: 'Deployment Strategies in DevOps — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/deployment-strategies-in-aws/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'You must rename a heavily used Postgres column during a canary rollout without downtime. What deployment sequence is safe?',
            correctAnswer: 'Use expand-and-contract: add the new column, dual-write from app, backfill existing rows, switch reads to the new column, then drop the old column in a later release.',
            explanation: 'During a canary or rolling update, old and new versions run concurrently and must both work against the schema.',
            rubric: 'Must describe additive expand phase, dual-read/write compatibility, and deferred destructive contract phase.',
          },
        ],
      }),
      makeTopic('DevOps foundations', {
        slug: 'sre-slos-and-postmortems',
        title: 'SLIs, SLOs, error budgets & postmortems',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Translate user-facing reliability into SLIs/SLOs, manage error budgets, and run blameless postmortems.',
        outcome: 'Calculate the monthly downtime budget for a 99.9% availability SLO and draft a blameless postmortem outline.',
        workedExample: '99.9% over 30 days (43,200 min) = 43.2 minutes of error budget per month.',
        practiceExercise: 'Define an availability SLI and latency SLI for a login API and specify what happens when error budget burns out.',
        expectedResult: 'Clear SLI formula (good events / valid events) and actionable error-budget policy.',
        troubleshootingHint: 'SLAs are external legal contracts; SLOs are stricter internal reliability targets.',
        reviewPrompt: 'How much downtime per 30-day month does a 99.9% SLO allow?',
        docTitle: 'Google SRE Book: Service Level Objectives',
        docUrl: 'https://sre.google/sre-book/service-level-objectives/',
        gfgTitle: 'Site Reliability Engineering (SRE) — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/software-engineering/site-reliability-engineering/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Approximately how much downtime per 30-day month is permitted under a 99.9% availability SLO?',
            options: ['~43 minutes', '~4.3 minutes', '~7.2 hours', '~24 hours'],
            correctAnswer: '~43 minutes',
            explanation: '0.1% of 43,200 minutes in 30 days equals 43.2 minutes.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 2. LINUX (8 topics)
  // =========================================================================
  {
    title: 'Linux',
    slug: 'linux',
    icon: 'linux',
    section: 'Foundations',
    description: 'Filesystem hierarchy, users, groups, file permissions, packages, systemd, storage/LVM, SSH hardening, and troubleshooting.',
    topics: [
      makeTopic('Linux', {
        slug: 'filesystem-and-navigation',
        title: 'Filesystem hierarchy & navigation',
        difficulty: 'BEGINNER',
        estimatedMinutes: 75,
        summary: 'Navigate the Linux FHS (/etc, /var, /opt, /usr, /proc) and inspect files safely.',
        outcome: 'Locate service configs, log directories, and active process metadata without guessing.',
        workedExample: 'ls -la /etc/nginx && ls -lh /var/log/syslog',
        practiceExercise: 'Explore /etc, /var/log, and /proc/meminfo on an isolated Ubuntu VM and record what each directory stores.',
        expectedResult: 'Accurate map of configuration, variable logs, and kernel virtual files.',
        troubleshootingHint: 'Use `pwd` and `realpath` if symlinks confuse your current directory.',
        reviewPrompt: 'Where do persistent system configuration files and rotating logs typically live?',
        docTitle: 'Filesystem Hierarchy Standard',
        docUrl: 'https://refspecs.linuxfoundation.org/FHS_3.0/fhs/index.html',
        gfgTitle: 'Linux File Hierarchy Structure — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/linux-file-hierarchy-structure/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which directory typically holds rotating system and application log files on Ubuntu?',
            options: ['/bin', '/var/log', '/boot', '/dev'],
            correctAnswer: '/var/log',
            explanation: '/var holds variable data files such as logs (/var/log), spools, and caches.',
          },
        ],
      }),
      makeTopic('Linux', {
        slug: 'users-groups-sudo',
        title: 'Users, groups & sudoers management',
        difficulty: 'BEGINNER',
        estimatedMinutes: 75,
        summary: 'Manage accounts, supplementary groups, `/etc/passwd`, `/etc/shadow`, and least-privilege `visudo` rules.',
        outcome: 'Create a non-root deploy user with scoped group membership and verify privileges safely.',
        workedExample: 'sudo useradd -m -s /bin/bash deploy && sudo usermod -aG devops deploy && id deploy',
        practiceExercise: 'Create a `devops` group and `testuser` account on a VM, grant sudo only for `systemctl status nginx` via `/etc/sudoers.d/`, and test both allowed and denied commands.',
        expectedResult: '`sudo -l -U testuser` lists only the permitted command and rejects arbitrary root shells.',
        troubleshootingHint: 'Always pass `-aG` (append) with `usermod` so you do not overwrite existing supplementary groups; always edit sudoers with `visudo`.',
        reviewPrompt: 'Why is `usermod -G group user` (without `-a`) dangerous?',
        docTitle: 'Ubuntu Server User Management',
        docUrl: 'https://ubuntu.com/server/docs/security-users',
        gfgTitle: 'User Management in Linux — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/user-management-in-linux/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which command adds user `alice` to the `docker` group without removing her from existing groups?',
            options: ['usermod -aG docker alice', 'usermod -G docker alice', 'groupadd docker alice', 'chown docker alice'],
            correctAnswer: 'usermod -aG docker alice',
            explanation: 'The `-a` flag appends to supplementary groups; omitting `-a` replaces all secondary groups.',
          },
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'MEDIUM',
            prompt: 'After running `usermod -aG docker yash`, running `docker ps` in the current shell still says Permission denied on `/var/run/docker.sock`. Why?',
            correctAnswer: 'Group membership changes apply to new login sessions; the user must re-login or run `newgrp docker` to refresh their process group list.',
            explanation: 'Existing shell processes inherit the supplementary group list from login time.',
          },
        ],
      }),
      {
        title: 'File permissions',
        slug: 'file-permissions',
        summary: 'Set read, write and execute permissions for users and groups. Verify access on your Ubuntu VM.',
        introMarkdown: `### Linux File Permissions\n\nLinux enforces discretionary access control using three permission classes (**user/owner**, **group**, **others**) and three primary bits: **read (4)**, **write (2)**, and **execute (1)**.\n\nOn regular files, execute allows running a script or binary. On **directories**, execute (\`x\`) allows **traversing/entering** the directory to access entries inside it, while read (\`r\`) allows listing entry names.`,
        measurableOutcome: 'Configure mode 640 and 750 permissions with chmod/chown on an isolated Ubuntu VM and verify read/denied behavior as a second unprivileged user.',
        workedExample: `\`\`\`bash
$ mkdir -p ~/perm-lab && cd ~/perm-lab
$ touch report.txt
$ chmod 640 report.txt
$ ls -l report.txt
-rw-r----- 1 yash yash 0 Dec 17 20:10 report.txt
\`\`\``,
        practiceExercise: `1. Create \`~/perm-lab/report.txt\` with sample text.\n2. Run \`chmod 640 report.txt\` and confirm \`-rw-r-----\` with \`ls -l\`.\n3. Change group ownership with \`sudo chown $USER:devops report.txt\`.\n4. Switch to a test user outside the \`devops\` group (\`sudo -u testuser cat report.txt\`) and verify \`Permission denied\`.`,
        expectedResult: 'Owner can read/write, members of the assigned group can read, and other users receive `Permission denied`.',
        troubleshootingHint: 'If a group member still gets Permission denied, check the execute (`x`) bit on every parent directory along the path (`namei -l /path/to/report.txt`).',
        reviewPrompt: 'What does the execute bit (`x`) do on a directory compared to a regular file, and what octal mode grants rwx to owner, r-x to group, and nothing to others?',
        difficulty: 'BEGINNER',
        estimatedMinutes: 90,
        steps: [
          { title: 'Review users and groups', kind: 'REVIEW', estimatedMinutes: 15, required: true },
          { title: 'Read permission strings', kind: 'LESSON', estimatedMinutes: 15, required: true },
          { title: 'Linux file permissions', kind: 'LAB', estimatedMinutes: 45, required: true },
          { title: 'Write lab notes', kind: 'NOTES', estimatedMinutes: 15, required: true },
          { title: 'Take the self-check', kind: 'SELF_CHECK', estimatedMinutes: 10, questionCount: 5, required: true },
        ],
        resources: [
          {
            title: 'Setting permissions',
            subtitle: 'GNU Coreutils manual',
            url: 'https://www.gnu.org/software/coreutils/manual/html_node/File-permissions.html',
            kind: 'DOC',
            iconColor: 'accent',
          },
          {
            title: 'Permissions in Linux — GeeksforGeeks',
            subtitle: 'GeeksforGeeks tutorial',
            url: 'https://www.geeksforgeeks.org/linux-unix/permissions-in-linux/',
            kind: 'ARTICLE',
            iconColor: 'g',
          },
        ],
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'With octal mode 640 on a regular file, what access does the group have?',
            options: ['Read and write', 'Read only', 'Execute only', 'No access'],
            correctAnswer: 'Read only',
            explanation: '6 = rw- (owner), 4 = r-- (group), 0 = --- (others).',
          },
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'What does the execute (x) bit allow on a Linux directory?',
            options: [
              'Running every file inside as root',
              'Traversing/entering the directory and accessing known paths inside it',
              'Deleting the directory even without write permission',
              'Listing filenames without needing read permission',
            ],
            correctAnswer: 'Traversing/entering the directory and accessing known paths inside it',
            explanation: 'Directory execute (search) bit permits cd and stat/open of known child paths; read (r) lists names.',
          },
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which command sets owner to alice and group to devops on app.conf?',
            options: ['chmod alice:devops app.conf', 'chown alice:devops app.conf', 'usermod alice:devops app.conf', 'chgrp alice:devops app.conf'],
            correctAnswer: 'chown alice:devops app.conf',
            explanation: 'chown user:group changes both file owner and group ownership.',
          },
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'HARD',
            prompt: 'A file has mode -rw-r----- owned by root:devs. User bob is in devs, yet `cat /srv/secret/app.env` returns Permission denied. What is the most likely cause?',
            options: [
              'A parent directory like /srv/secret lacks the execute (x) bit for group/others',
              'The file needs mode 777 to be read with cat',
              'cat requires SUID root on Ubuntu',
              'Group permissions only work on directories',
            ],
            correctAnswer: 'A parent directory like /srv/secret lacks the execute (x) bit for group/others',
            explanation: 'Every ancestor directory along the path must grant traversal (x) permission to reach the target file.',
          },
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which octal mode corresponds to -rwxr-x---?',
            options: ['750', '755', '640', '705'],
            correctAnswer: '750',
            explanation: 'rwx=7, r-x=5, ---=0 -> 750.',
          },
        ],
      },
      makeTopic('Linux', {
        slug: 'package-management',
        title: 'Package management (APT & dpkg)',
        difficulty: 'BEGINNER',
        estimatedMinutes: 60,
        summary: 'Install, inspect, pin, and audit Debian/Ubuntu packages and unattended security upgrades.',
        outcome: 'Inspect package origins, verify GPG-signed repos, and configure unattended security patching.',
        workedExample: 'apt-cache policy nginx && dpkg -L nginx | head -n 20',
        practiceExercise: 'Check upgradable packages with `apt list --upgradable`, inspect which package owns `/usr/bin/curl` via `dpkg -S`, and review `/etc/apt/apt.conf.d/20auto-upgrades`.',
        expectedResult: 'Clean package provenance check with automatic security updates verified.',
        troubleshootingHint: 'If `apt update` fails with a missing Release file on Ubuntu, check `/etc/apt/sources.list.d/` for stale `cdrom.sources`.',
        reviewPrompt: 'What is the difference between `apt update` and `apt upgrade`?',
        docTitle: 'Ubuntu Package Management Guide',
        docUrl: 'https://ubuntu.com/server/docs/package-management',
        gfgTitle: 'APT Command in Linux — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/apt-command-in-linux-with-examples/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which command identifies which installed Debian/Ubuntu package owns `/usr/sbin/nginx`?',
            options: ['dpkg -S /usr/sbin/nginx', 'apt update nginx', 'lsmod nginx', 'chmod -S nginx'],
            correctAnswer: 'dpkg -S /usr/sbin/nginx',
            explanation: '`dpkg -S` searches installed package file lists to find the owning package.',
          },
        ],
      }),
      makeTopic('Linux', {
        slug: 'systemd-and-processes',
        title: 'Processes & systemd services',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Inspect processes with ps/ss and manage unit files, restarts, and logs with systemd.',
        outcome: 'Create a safe systemd user service and inspect its status and journal output.',
        workedExample: 'systemctl status nginx --no-pager && journalctl -u nginx -n 30',
        practiceExercise: 'Write a simple systemd service in a local VM that runs a safe script, enable it, and verify with `systemctl status`.',
        expectedResult: 'Service reports active (running) with expected journald log entries.',
        troubleshootingHint: 'After editing a unit file, always run `systemctl daemon-reload` before restarting.',
        reviewPrompt: 'What is the difference between `systemctl enable` and `systemctl start`?',
        docTitle: 'systemd.service man page',
        docUrl: 'https://www.freedesktop.org/software/systemd/man/systemd.service.html',
        gfgTitle: 'Systemctl Command in Linux — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/systemctl-in-unix/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which command reloads systemd unit definitions from disk after editing a .service file?',
            options: ['systemctl daemon-reload', 'systemctl refresh', 'systemctl reboot', 'service reload-all'],
            correctAnswer: 'systemctl daemon-reload',
            explanation: 'daemon-reload tells systemd to re-read modified unit files before starting/restarting services.',
          },
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'HARD',
            prompt: 'A systemd service keeps restarting every 5 seconds (`status=203/EXEC`). What does exit code `203/EXEC` mean and how do you diagnose it?',
            correctAnswer: 'systemd could not execute the binary in ExecStart — check that the path is absolute, the file exists, has execute (+x) permission, valid shebang, and is not blocked by AppArmor/noexec.',
            explanation: 'Exit status 203/EXEC happens before the app code runs, when execve() fails on the ExecStart binary.',
            rubric: 'Identifies ExecStart path/permissions/shebang/noexec causes.',
          },
        ],
      }),
      makeTopic('Linux', {
        slug: 'storage-disks-lvm',
        title: 'Disks, filesystems, fstab & LVM',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Inspect block devices, mount partitions persistently via UUID in `/etc/fstab`, and grow LVM volumes online.',
        outcome: 'Inspect disk usage (`df -h`, `lsblk -f`, `du -sh`) and explain online LVM expansion.',
        workedExample: 'lsblk -f && df -hT && sudo lvextend -r -l +100%FREE /dev/ubuntu-vg/ubuntu-lv',
        practiceExercise: 'Inspect all block devices and UUIDs with `lsblk -f` and `cat /etc/fstab`, and identify the top 5 largest directories under `/var` with `du -h --max-depth=1`.',
        expectedResult: 'Clear storage map plus safe fstab verification (`sudo findmnt --verify`).',
        troubleshootingHint: 'Always test `/etc/fstab` edits with `sudo mount -a` and `findmnt --verify` before rebooting; use `nofail` on secondary disks.',
        reviewPrompt: 'Why can `df -h` report 100% disk full even after you deleted a huge log file?',
        docTitle: 'Linux LVM Administrator Guide',
        docUrl: 'https://ubuntu.com/server/docs/storage-lvm',
        gfgTitle: 'Logical Volume Manager (LVM) in Linux — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/logical-volume-manager-lvm-tutorial/',
        questions: [
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'HARD',
            prompt: 'You deleted a 20 GB log file, yet `df -h` still shows 100% disk usage. What caused this and how do you reclaim the space safely?',
            correctAnswer: 'A running process still holds an open file descriptor to the deleted file (`lsof +L1`). Reload or restart that service (or truncate instead of rm next time) so the kernel frees the blocks.',
            explanation: 'Unlinking removes the directory entry, but ext4/xfs only frees disk blocks once all open file handles close.',
            rubric: 'Mentions open file descriptors, `lsof +L1`, and reloading/restarting the owning process.',
          },
        ],
      }),
      makeTopic('Linux', {
        slug: 'ssh-hardening-and-firewalls',
        title: 'SSH keys, hardening, UFW & Fail2ban',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Secure Linux hosts with Ed25519 SSH keys, `PermitRootLogin no`, default-deny UFW, and Fail2ban.',
        outcome: 'Configure key-based SSH login, validate `sshd -t`, and inspect active UFW and Fail2ban jails.',
        workedExample: 'ssh-keygen -t ed25519 && sudo sshd -t && sudo ufw status numbered',
        practiceExercise: 'Audit `/etc/ssh/sshd_config.d/` on a test VM, verify `sshd -t`, and confirm UFW denies unexpected inbound ports while preserving SSH.',
        expectedResult: 'Passwordless key auth succeeds, root SSH is disabled, and UFW default incoming is deny.',
        troubleshootingHint: 'Always test a new SSH login in a second terminal before closing your active root/admin SSH session.',
        reviewPrompt: 'What permissions must `~/.ssh` and `~/.ssh/authorized_keys` have for OpenSSH to accept keys?',
        docTitle: 'OpenSSH Server Configuration (sshd_config)',
        docUrl: 'https://man.openbsd.org/sshd_config',
        gfgTitle: 'SSH Command in Linux — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/ssh-command-in-linux-with-examples/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which command validates OpenSSH daemon syntax before reloading `sshd`?',
            options: ['sudo sshd -t', 'ssh --verify', 'systemctl check ssh', 'ufw test ssh'],
            correctAnswer: 'sudo sshd -t',
            explanation: '`sshd -t` tests configuration validity without restarting the live SSH daemon.',
          },
        ],
      }),
      makeTopic('Linux', {
        slug: 'linux-performance-troubleshooting',
        title: 'CPU, memory, I/O & load troubleshooting',
        difficulty: 'ADVANCED',
        estimatedMinutes: 90,
        summary: 'Diagnose high load average, OOM kills, iowait bottlenecks, and zombie processes systematically.',
        outcome: 'Apply the USE method (Utilization, Saturation, Errors) using `uptime`, `vmstat`, `iostat`, and `dmesg`.',
        workedExample: 'vmstat 1 5 && free -h && dmesg -T | grep -i oom',
        practiceExercise: 'Run `vmstat 1 5`, `free -h`, and `ps aux --sort=-%mem | head` on your VM and explain the difference between `free` and `available` memory.',
        expectedResult: 'Accurate interpretation of Linux page cache, swap activity, and load average vs CPU cores.',
        troubleshootingHint: 'High load average with low CPU % often indicates processes blocked in uninterruptible disk I/O (`D` state).',
        reviewPrompt: 'Why is Linux `available` memory more meaningful than `free` memory?',
        docTitle: 'Brendan Gregg: Linux Performance Analysis in 60s',
        docUrl: 'https://netflixtechblog.com/linux-performance-analysis-in-60-000-milliseconds-accc10403c55',
        gfgTitle: 'Linux Commands & System Monitoring — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/linux-commands-cheat-sheet/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'A 2-core server shows load average 12.0, but CPU utilization is only 15% user / 5% sys. What is the likely cause and which commands confirm it?',
            correctAnswer: 'Processes are blocked in uninterruptible sleep (D state), usually waiting on saturated disk I/O or NFS. Confirm with `vmstat 1` (wa column / b column), `iostat -xz 1`, and `ps aux | awk \'$8 ~ /D/\'`.',
            explanation: 'Linux load average counts both runnable (R) and uninterruptible I/O wait (D) tasks.',
            rubric: 'Identifies D-state / I/O saturation and names `vmstat`/`iostat`/`ps`.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 3. NETWORKING (6 topics)
  // =========================================================================
  {
    title: 'Networking',
    slug: 'networking',
    icon: 'Network',
    section: 'Foundations',
    description: 'OSI/TCP-IP, CIDR subnetting, DNS, HTTP/TLS, routing/NAT, Nginx reverse proxies, and packet debugging.',
    topics: [
      makeTopic('Networking', {
        slug: 'osi-tcp-ip-model',
        title: 'OSI & TCP/IP layers and handshakes',
        difficulty: 'BEGINNER',
        estimatedMinutes: 75,
        summary: 'Understand L2/L3/L4/L7 responsibilities, TCP three-way handshake, and TCP vs UDP trade-offs.',
        outcome: 'Map common DevOps tools (ARP, IP/CIDR, TCP ports, HTTP/TLS) to their exact network layer.',
        workedExample: 'Client SYN -> Server SYN-ACK -> Client ACK -> TLS ClientHello -> HTTP GET /health',
        practiceExercise: 'Inspect local ARP neighbors (`ip neigh`), routing (`ip route`), and active TCP states (`ss -tan`).',
        expectedResult: 'Clear breakdown of ESTABLISHED, LISTEN, and TIME_WAIT states.',
        troubleshootingHint: 'Connection refused = TCP RST (port closed); Connection timed out = firewall drop or routing black hole.',
        reviewPrompt: 'What is the diagnostic difference between `Connection refused` and `Connection timed out`?',
        docTitle: 'RFC 9293: Transmission Control Protocol (TCP)',
        docUrl: 'https://datatracker.ietf.org/doc/html/rfc9293',
        gfgTitle: 'TCP/IP Model — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/computer-networks/tcp-ip-model/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'When `curl` returns `Connection refused` immediately, what happened at Layer 4?',
            options: [
              'The target host replied with a TCP RST because no process is listening on that port (or firewall rejected it)',
              'DNS lookup failed',
              'The TLS certificate expired',
              'Packets were silently dropped with no response',
            ],
            correctAnswer: 'The target host replied with a TCP RST because no process is listening on that port (or firewall rejected it)',
            explanation: 'An immediate Connection refused means network reachability succeeded and the destination sent TCP RST.',
          },
        ],
      }),
      makeTopic('Networking', {
        slug: 'cidr-and-subnet-masks',
        title: 'IP addressing & CIDR subnet masks',
        difficulty: 'BEGINNER',
        estimatedMinutes: 90,
        summary: 'Calculate network, broadcast, and usable host ranges for IPv4 CIDR blocks.',
        outcome: 'Partition a /24 network into /26 subnets accurately without a calculator.',
        workedExample: '192.168.10.0/26 -> mask 255.255.255.192 -> 64 addresses (62 usable hosts: .1 to .62).',
        practiceExercise: 'Inspect local interfaces with `ip addr` and `ip route` on your VM and calculate the subnet range of your primary interface.',
        expectedResult: 'Correctly identified interface CIDR, gateway IP, and usable host count.',
        troubleshootingHint: 'Remember usable hosts = 2^(32 - prefix) - 2 (excluding network and broadcast addresses).',
        reviewPrompt: 'How many usable IPv4 host addresses exist in a /27 subnet?',
        docTitle: 'RFC 4632: Classless Inter-domain Routing (CIDR)',
        docUrl: 'https://datatracker.ietf.org/doc/html/rfc4632',
        gfgTitle: 'Classless Inter-Domain Routing (CIDR) — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/computer-networks/classless-inter-domain-routing-cidr/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'How many usable host IPv4 addresses are in a /26 subnet?',
            options: ['30', '62', '64', '126'],
            correctAnswer: '62',
            explanation: '32 - 26 = 6 host bits -> 2^6 = 64 addresses minus network and broadcast = 62 usable hosts.',
          },
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Which CIDR block covers exactly 256 IPv4 addresses (10.0.4.0 through 10.0.4.255)?',
            options: ['10.0.4.0/24', '10.0.4.0/16', '10.0.4.0/25', '10.0.4.0/22'],
            correctAnswer: '10.0.4.0/24',
            explanation: 'A /24 leaves 8 host bits -> 2^8 = 256 total addresses.',
          },
        ],
      }),
      makeTopic('Networking', {
        slug: 'dns-and-http-troubleshooting',
        title: 'DNS lookups & HTTP/TLS debugging',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Trace DNS A/AAAA/CNAME/TXT resolution with dig and inspect TLS handshakes with curl.',
        outcome: 'Diagnose whether a connection failure is DNS, TCP port reachability, TLS cert, or HTTP app layer.',
        workedExample: 'dig +short example.com A && curl -Iv https://example.com',
        practiceExercise: 'Run `dig` against a public domain, inspect TTL and authoritative answers, and test local listening sockets with `ss -tulpn`.',
        expectedResult: 'Clear breakdown of DNS resolution path and open listening TCP ports.',
        troubleshootingHint: 'If curl hangs before TLS, check firewall rules and `ss -tln` on the target port.',
        reviewPrompt: 'What is the difference between a DNS A record and a CNAME record?',
        docTitle: 'MDN: An overview of HTTP',
        docUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview',
        gfgTitle: 'Domain Name System (DNS) — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/computer-networks/domain-name-system-dns-in-application-layer/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which tool shows active listening TCP/UDP sockets on modern Linux systems?',
            options: ['ss -tulpn', 'df -h', 'lsblk', 'chmod -R'],
            correctAnswer: 'ss -tulpn',
            explanation: '`ss` (socket statistics) replaces netstat for inspecting listening TCP/UDP ports and owning processes.',
          },
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'MEDIUM',
            prompt: 'A browser reports `ERR_CERT_COMMON_NAME_INVALID` on `https://app.example.com`. What does `openssl s_client -connect app.example.com:443 -servername app.example.com` help verify?',
            correctAnswer: 'It shows the exact certificate chain and Subject Alternative Names (SANs) returned by the server for that SNI hostname.',
            explanation: 'Missing SNI or a certificate lacking the subdomain in its SAN list causes hostname mismatch errors.',
          },
        ],
      }),
      makeTopic('Networking', {
        slug: 'routing-nat-and-vpn',
        title: 'Routing tables, NAT & WireGuard VPNs',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Trace packet forwarding, NAT/CGNAT traversal, and encrypted overlay networks like WireGuard/Tailscale.',
        outcome: 'Explain how a home server behind CGNAT serves traffic safely via outbound tunnels or mesh VPNs.',
        workedExample: 'ip route get 1.1.1.1 && traceroute -n 1.1.1.1',
        practiceExercise: 'Inspect your host routing table (`ip route show`) and compare direct NAT port-forwarding vs outbound Cloudflare Tunnel / Tailscale WireGuard.',
        expectedResult: 'Clear diagram of default gateway, RFC1918 private subnets, and tunnel encapsulation.',
        troubleshootingHint: 'When Docker bridges cannot reach host MagicDNS (`100.100.100.100`), configure explicit upstream DNS like `1.1.1.1` on containers.',
        reviewPrompt: 'Why does CGNAT prevent traditional router port forwarding?',
        docTitle: 'WireGuard Conceptual Overview',
        docUrl: 'https://www.wireguard.com/',
        gfgTitle: 'Network Address Translation (NAT) — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/computer-networks/network-address-translation-nat/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Which IPv4 range is reserved for Carrier-Grade NAT (CGNAT) and also used by Tailscale?',
            options: ['100.64.0.0/10', '8.8.8.0/24', '127.0.0.0/8', '169.254.0.0/16'],
            correctAnswer: '100.64.0.0/10',
            explanation: 'RFC 6598 reserves 100.64.0.0/10 for shared address space (CGNAT), avoiding collisions with RFC 1918 LANs.',
          },
        ],
      }),
      makeTopic('Networking', {
        slug: 'reverse-proxies-nginx',
        title: 'Nginx reverse proxy, TLS & load balancing',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Configure Nginx virtual hosts, `X-Forwarded-*` headers, WebSocket upgrades, and upstream health checks.',
        outcome: 'Proxy `/api/` to a backend port while serving SPA static assets on a single origin with proper forwarded headers.',
        workedExample: 'nginx -t && sudo systemctl reload nginx',
        practiceExercise: 'Write an Nginx server block that preserves `X-Forwarded-Proto`, adds security headers, and proxies `/api/` to `127.0.0.1:3001`.',
        expectedResult: '`nginx -t` passes and backend sees the real client scheme (`https`) and host.',
        troubleshootingHint: 'If a reverse proxy overwrites `X-Forwarded-Proto` with `$scheme` behind Cloudflare Tunnel, secure cookies can break — preserve `$http_x_forwarded_proto` when present.',
        reviewPrompt: 'Why must a reverse proxy pass `Host`, `X-Forwarded-For`, and `X-Forwarded-Proto` to upstream apps?',
        docTitle: 'Nginx Reverse Proxy Guide',
        docUrl: 'https://docs.nginx.com/nginx/admin-guide/web-server/reverse-proxy/',
        gfgTitle: 'Nginx Reverse Proxy — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/operating-systems/what-is-nginx-web-server-and-how-to-install-it/',
        questions: [
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'HARD',
            prompt: 'Users behind Cloudflare + Nginx get HTTP 502 Bad Gateway on `/api/login`, while static HTML returns 200. What are the first three checks?',
            correctAnswer: '1) Check Nginx error logs (`/var/log/nginx/error.log`) for upstream connection refused/reset; 2) Verify the upstream API process is running and listening on the expected host/port (`ss -tln`); 3) Check Docker network/firewall reachability between Nginx and the API.',
            explanation: '502 means Nginx itself is healthy, but it failed to get a valid HTTP response from the upstream backend.',
            rubric: 'Distinguishes Nginx 200 static vs 502 upstream failure and checks error.log + upstream socket.',
          },
        ],
      }),
      makeTopic('Networking', {
        slug: 'packet-capture-tcpdump',
        title: 'Firewalls (iptables/nftables) & tcpdump',
        difficulty: 'ADVANCED',
        estimatedMinutes: 90,
        summary: 'Inspect live packets with `tcpdump` and trace firewall packet drops across UFW/iptables chains.',
        outcome: 'Capture HTTP/DNS packets on an interface with BPF filters without flooding the terminal.',
        workedExample: 'sudo tcpdump -ni any port 53 -c 10',
        practiceExercise: 'Run a bounded `tcpdump` capture for 10 DNS packets while executing `dig example.com` in another terminal.',
        expectedResult: 'Observed UDP port 53 query and response packets with source/destination IPs.',
        troubleshootingHint: 'Always pass `-n` (skip DNS lookups) and `-c <count>` so `tcpdump` exits cleanly.',
        reviewPrompt: 'Why does Docker bypass UFW INPUT rules when a container publishes `-p 8080:80`?',
        docTitle: 'tcpdump Official Man Page',
        docUrl: 'https://www.tcpdump.org/manpages/tcpdump.1.html',
        gfgTitle: 'tcpdump Command in Linux — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/tcpdump-command-in-linux-with-examples/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'HARD',
            prompt: 'Why can a container published with `-p 8080:80` remain reachable externally even when UFW denies port 8080 on INPUT?',
            options: [
              'Docker inserts DNAT rules in the NAT/FORWARD chain before UFW INPUT rules evaluate',
              'UFW only filters UDP traffic',
              'Linux ignores firewalls for port 8080',
              'Docker disables the kernel network stack',
            ],
            correctAnswer: 'Docker inserts DNAT rules in the NAT/FORWARD chain before UFW INPUT rules evaluate',
            explanation: 'Published container ports are routed through FORWARD (DOCKER-USER), not INPUT, unless bound to `127.0.0.1:8080:80`.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 4. SHELL SCRIPTING (5 topics)
  // =========================================================================
  {
    title: 'Shell scripting',
    slug: 'shell-scripting',
    icon: 'bash',
    section: 'Foundations',
    description: 'Strict-mode Bash scripts, pipes, redirection, grep/sed/awk/jq, functions, traps, and cron automation.',
    topics: [
      makeTopic('Shell scripting', {
        slug: 'bash-strict-mode-and-redirection',
        title: 'Pipes, redirection & strict-mode Bash',
        difficulty: 'BEGINNER',
        estimatedMinutes: 90,
        summary: 'Write predictable Bash scripts using `set -euo pipefail`, quoting, and stdout/stderr redirection.',
        outcome: 'Build a reusable backup check script that fails fast on errors and logs stderr cleanly.',
        workedExample: '#!/usr/bin/env bash\nset -euo pipefail\ndf -h / | awk \'NR==2 {print $5}\'',
        practiceExercise: 'Write a script in a temp folder that checks disk usage, redirects stderr to an error log (`2>err.log`), and validates with `shellcheck`.',
        expectedResult: 'Zero shellcheck warnings and non-zero exit code when a simulated command fails.',
        troubleshootingHint: 'Always double-quote `"$var"` to prevent word splitting on filenames with spaces.',
        reviewPrompt: 'What does `2>&1` do in a shell command pipeline?',
        docTitle: 'GNU Bash Reference Manual',
        docUrl: 'https://www.gnu.org/software/bash/manual/bash.html',
        gfgTitle: 'Input/Output Redirection in Linux — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/input-output-redirection-in-linux/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'What does `set -o pipefail` ensure in a Bash script?',
            options: [
              'A pipeline fails if any command in it exits non-zero, not just the last command',
              'Pipes run in parallel background threads',
              'Stderr is silently discarded',
              'Unset variables default to empty strings',
            ],
            correctAnswer: 'A pipeline fails if any command in it exits non-zero, not just the last command',
            explanation: 'Without pipefail, a pipeline returns the exit status of its rightmost command even if earlier stages failed.',
          },
        ],
      }),
      makeTopic('Shell scripting', {
        slug: 'bash-variables-conditionals-loops',
        title: 'Variables, conditionals, loops & exit codes',
        difficulty: 'BEGINNER',
        estimatedMinutes: 75,
        summary: 'Use `[[ ... ]]` tests, parameter expansion (`${VAR:-default}`), loops, and meaningful exit codes.',
        outcome: 'Write a loop that checks HTTP health across a list of URLs and exits non-zero if any endpoint fails.',
        workedExample: 'PORT="${API_PORT:-3001}"\nfor url in "$@"; do curl -fsS "$url" >/dev/null || exit 1; done',
        practiceExercise: 'Build a health-check script that iterates over 3 local URLs, counts failures, and returns exit code 1 if failures > 0.',
        expectedResult: 'Exit status `$?` is 0 when all pass and 1 when any URL fails.',
        troubleshootingHint: 'Never parse `ls` in a `for` loop — iterate directly over globs like `for f in *.log; do ...`.',
        reviewPrompt: 'Why is `[[ -f "$path" ]]` safer than `[ -f $path ]` in Bash?',
        docTitle: 'Bash Conditional Expressions',
        docUrl: 'https://www.gnu.org/software/bash/manual/html_node/Bash-Conditional-Expressions.html',
        gfgTitle: 'Bash Scripting Introduction — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/bash-scripting-introduction-to-bash-and-bash-scripting/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'What does `${PORT:-8080}` evaluate to if `PORT` is unset or empty?',
            options: ['8080', 'Empty string', 'Syntax error', '0'],
            correctAnswer: '8080',
            explanation: '`${VAR:-default}` substitutes `default` when VAR is unset or empty.',
          },
        ],
      }),
      makeTopic('Shell scripting', {
        slug: 'text-processing-grep-sed-awk',
        title: 'Text processing with grep, sed, awk & jq',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Extract insights from Nginx access logs, CSVs, and JSON APIs directly from the terminal.',
        outcome: 'Compute top 10 client IPs and HTTP 5xx counts from an Nginx access log in one pipeline.',
        workedExample: 'awk \'$9 >= 500 {print $1, $7, $9}\' access.log | sort | uniq -c | sort -nr | head',
        practiceExercise: 'Parse a JSON API response with `jq` and aggregate status codes from a sample log file with `awk` + `sort` + `uniq -c`.',
        expectedResult: 'Sorted counts of status codes and clean JSON field extraction.',
        troubleshootingHint: 'Use `jq -r` (raw output) when storing extracted strings in Bash variables to strip surrounding quotes.',
        reviewPrompt: 'When should you choose `jq` instead of `grep`/`sed` for structured data?',
        docTitle: 'jq Manual',
        docUrl: 'https://jqlang.org/manual/',
        gfgTitle: 'AWK Command in Linux — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/awk-command-unixlinux-examples/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Which pipeline counts the most frequent IP addresses (field 1) in `access.log`?',
            options: [
              'awk \'{print $1}\' access.log | sort | uniq -c | sort -nr | head',
              'uniq -c access.log | awk \'{print $1}\'',
              'grep -c access.log | sort',
              'sed -n 1p access.log',
            ],
            correctAnswer: 'awk \'{print $1}\' access.log | sort | uniq -c | sort -nr | head',
            explanation: '`uniq` only collapses adjacent duplicates, so `sort` must precede `uniq -c`.',
          },
        ],
      }),
      makeTopic('Shell scripting', {
        slug: 'bash-functions-traps-arguments',
        title: 'Functions, CLI flags & cleanup traps',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Structure maintainable scripts with `local` variables, `getopts`, and `trap cleanup EXIT`.',
        outcome: 'Guarantee temp files and maintenance locks are always cleaned up even if a script fails midway.',
        workedExample: 'TMPDIR=$(mktemp -d)\ntrap \'rm -rf "$TMPDIR"\' EXIT',
        practiceExercise: 'Write a script that creates a temp directory with `mktemp -d`, registers an `EXIT` trap, simulates an error, and proves the temp directory was deleted.',
        expectedResult: 'Temp directory disappears automatically on both success and failure.',
        troubleshootingHint: 'Always mark function variables `local` so they do not silently overwrite globals.',
        reviewPrompt: 'Why is `trap cleanup EXIT` better than placing cleanup commands only at the bottom of a script?',
        docTitle: 'GNU Bash Trap Builtin',
        docUrl: 'https://www.gnu.org/software/bash/manual/html_node/Bourne-Shell-Builtins.html',
        gfgTitle: 'Shell Scripting Functions — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/bash-scripting-functions/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'MEDIUM',
            prompt: 'A backup script puts an app into maintenance mode, dumps the DB, then disables maintenance mode. The DB dump crashes midway under `set -e` and leaves the site stuck in maintenance mode. How do you fix this?',
            correctAnswer: 'Register a `trap` on `EXIT` that disables maintenance mode so it runs automatically even when `set -e` aborts on error.',
            explanation: 'An EXIT trap executes regardless of whether the script exits normally or fails midway.',
          },
        ],
      }),
      makeTopic('Shell scripting', {
        slug: 'cron-and-automation-scripts',
        title: 'Cron schedules, systemd timers & logrotate',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Schedule recurring maintenance safely with cron expressions, locking (`flock`), and log rotation.',
        outcome: 'Create a non-overlapping scheduled job using `flock` and verify its execution log.',
        workedExample: '0 3 * * * /usr/bin/flock -n /tmp/backup.lock /opt/scripts/backup.sh >> /var/log/backup.log 2>&1',
        practiceExercise: 'Translate 5 cron schedules (`0 3 * * *`, `*/15 * * * *`, `0 2 * * 0`) and wrap a sample script with `flock -n` to prevent concurrent runs.',
        expectedResult: 'Second overlapping run exits cleanly instead of corrupting backup files.',
        troubleshootingHint: 'Cron runs with a minimal `PATH` (`/usr/bin:/bin`); always specify full paths or export `PATH` explicitly.',
        reviewPrompt: 'Why does a script often work interactively in SSH but fail inside `cron`?',
        docTitle: 'crontab(5) Manual Page',
        docUrl: 'https://man7.org/linux/man-pages/man5/crontab.5.html',
        gfgTitle: 'Crontab in Linux — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/linux-unix/crontab-in-linux-with-examples/',
        questions: [
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'MEDIUM',
            prompt: 'A backup script works when run manually in SSH, but fails every night in `crontab` with `command not found`. What is the most common cause?',
            correctAnswer: 'Cron executes with a minimal environment and `PATH` (missing `/usr/local/bin` or `~/.local/bin`), so commands need explicit absolute paths or `PATH` defined in the script/crontab.',
            explanation: 'Cron does not load interactive `~/.bashrc` PATH customizations.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 5. GIT & GITHUB (5 topics)
  // =========================================================================
  {
    title: 'Git & GitHub',
    slug: 'git-github',
    icon: 'git',
    section: 'Foundations',
    description: 'Commits, branching, rebasing, merge conflicts, reset/revert/reflog, workflows, and repo security.',
    topics: [
      makeTopic('Git & GitHub', {
        slug: 'git-internals-and-commits',
        title: 'Working tree, staging area & commit history',
        difficulty: 'BEGINNER',
        estimatedMinutes: 60,
        summary: 'Master Git’s three trees (working directory, index/staging, HEAD), atomic commits, and `git log` inspection.',
        outcome: 'Stage partial hunks with `git add -p` and inspect commit diffs cleanly.',
        workedExample: 'git add -p && git diff --staged && git commit -m "Fix healthcheck timeout"',
        practiceExercise: 'Make two unrelated edits in one file, stage only one hunk with `git add -p`, and commit them separately.',
        expectedResult: 'Two clean, focused atomic commits visible in `git log --oneline`.',
        troubleshootingHint: 'Use `git diff --staged` before committing to review exactly what enters history.',
        reviewPrompt: 'What is the difference between `git diff` and `git diff --staged`?',
        docTitle: 'Pro Git Book: Recording Changes',
        docUrl: 'https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository',
        gfgTitle: 'Git Tutorial — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/git/git-tutorial/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which command displays changes that are currently staged for the next commit?',
            options: ['git diff --staged', 'git status --all', 'git log -1', 'git branch -v'],
            correctAnswer: 'git diff --staged',
            explanation: '`git diff --staged` (or `--cached`) compares the staging index against HEAD.',
          },
        ],
      }),
      makeTopic('Git & GitHub', {
        slug: 'git-branches-and-prs',
        title: 'Branches, rebasing & pull requests',
        difficulty: 'BEGINNER',
        estimatedMinutes: 75,
        summary: 'Isolate changes on feature branches, resolve merge conflicts cleanly, and review pull requests.',
        outcome: 'Create a branch, simulate a conflict, resolve it, and inspect linear history with `git log --graph`.',
        workedExample: 'git switch -c feat/healthcheck && git add . && git commit -m "Add /health endpoint"',
        practiceExercise: 'In a local scratch repo, edit the same line on two branches, merge them, resolve conflict markers, and verify tests pass.',
        expectedResult: 'Clean commit history with conflict resolved and working tree clean.',
        troubleshootingHint: 'Use `git status` and `git diff --check` to ensure no stray `<<<<<<<` conflict markers remain.',
        reviewPrompt: 'When should you avoid `git rebase` on a branch?',
        docTitle: 'Pro Git Book: Branching',
        docUrl: 'https://git-scm.com/book/en/v2/Git-Branching-Branches-in-a-Nutshell',
        gfgTitle: 'Branching Strategies in Git — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/git/branching-strategies-in-git/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Why should you avoid rebasing commits already pushed to a shared main branch?',
            options: [
              'Rebase rewrites commit hashes and forces teammates to reconcile diverged history',
              'Git forbids rebasing on branches named main',
              'Rebase deletes untracked files automatically',
              'Rebase cannot handle more than 3 commits',
            ],
            correctAnswer: 'Rebase rewrites commit hashes and forces teammates to reconcile diverged history',
            explanation: 'Rewriting public history breaks other contributors’ tracking branches and requires force-pushing.',
          },
        ],
      }),
      makeTopic('Git & GitHub', {
        slug: 'merge-conflicts-and-cherry-pick',
        title: 'Merge conflicts, stash, cherry-pick & bisect',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Resolve three-way conflicts confidently, port hotfixes with `cherry-pick`, and pinpoint regressions with `git bisect`.',
        outcome: 'Use `git bisect` to locate the exact commit that broke a unit test.',
        workedExample: 'git bisect start && git bisect bad HEAD && git bisect good v1.0.0',
        practiceExercise: 'Use `git cherry-pick` to copy one hotfix commit onto a release branch without merging unfinished feature work.',
        expectedResult: 'Only the selected hotfix commit is applied cleanly to the release branch.',
        troubleshootingHint: 'If a rebase or cherry-pick goes wrong, run `git cherry-pick --abort` or `git rebase --abort` to return safely.',
        reviewPrompt: 'How does `git bisect` find a regression commit in O(log N) steps?',
        docTitle: 'Git Bisect Documentation',
        docUrl: 'https://git-scm.com/docs/git-bisect',
        gfgTitle: 'Merge Conflicts in Git — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/git/git-merge-and-merge-conflict/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Which Git command performs a binary search across commit history to identify the commit that introduced a bug?',
            options: ['git bisect', 'git blame', 'git stash', 'git grep'],
            correctAnswer: 'git bisect',
            explanation: '`git bisect` tests midpoint commits between known-good and known-bad commits in O(log N) steps.',
          },
        ],
      }),
      makeTopic('Git & GitHub', {
        slug: 'git-reset-revert-reflog',
        title: 'Undoing mistakes: reset, revert & reflog',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Choose safely between `git revert` (shared branches) and `git reset` (local), and recover lost commits via `reflog`.',
        outcome: 'Recover a commit after an accidental `git reset --hard` using `git reflog`.',
        workedExample: 'git revert <bad-sha>  # safe on main\ngit reflog            # recover lost local HEAD',
        practiceExercise: 'In a scratch repo, run `git reset --hard HEAD~1`, then locate the orphaned commit in `git reflog` and restore it.',
        expectedResult: 'Lost commit restored intact without losing work.',
        troubleshootingHint: 'Always prefer `git revert` on pushed shared branches; it creates a new inverse commit without rewriting history.',
        reviewPrompt: 'What is the difference between `git reset --soft`, `--mixed`, and `--hard`?',
        docTitle: 'Pro Git Book: Reset Demystified',
        docUrl: 'https://git-scm.com/book/en/v2/Git-Tools-Reset-Demystified',
        gfgTitle: 'Git Reset vs Git Revert — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/git/git-difference-between-git-revert-checkout-and-reset/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'A broken commit was pushed to `main` two hours ago and three teammates have already pulled it. Should you use `git reset --hard` or `git revert`?',
            correctAnswer: 'Use `git revert <commit>` to append a new inverse commit without rewriting shared history.',
            explanation: 'Resetting and force-pushing `main` corrupts teammates’ branches and violates branch protection.',
          },
        ],
      }),
      makeTopic('Git & GitHub', {
        slug: 'github-security-branch-protection',
        title: 'Branch protection, CODEOWNERS & secret scanning',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 60,
        summary: 'Protect `main` with required CI checks, PR reviews, signed commits, and secret leak remediation.',
        outcome: 'Configure a `.gitignore`, `CODEOWNERS` file, and describe the immediate response to a leaked API key.',
        workedExample: '.github/CODEOWNERS:\n/deploy/ @devops-team\n/packages/db/prisma/ @db-owners',
        practiceExercise: 'Audit a repository for accidentally tracked `.env` files and document the exact remediation steps (revoke secret first, then purge history).',
        expectedResult: 'Security checklist emphasizing immediate credential rotation before history rewrite.',
        troubleshootingHint: 'Deleting a secret in a new commit does NOT remove it from Git history — always rotate the leaked credential immediately.',
        reviewPrompt: 'What is the very first action you must take if an API key is accidentally pushed to GitHub?',
        docTitle: 'GitHub Protected Branches',
        docUrl: 'https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches',
        gfgTitle: 'GitHub Tutorial — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/git/git-vs-github/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'A developer accidentally pushes a production database password to a public GitHub repo and immediately pushes a second commit deleting it. Is the secret safe?',
            correctAnswer: 'No — the secret remains in Git commit history and automated scanners scrape public pushes within seconds. Immediately rotate/revoke the password first, then rewrite history if needed.',
            explanation: 'Assume any pushed secret is compromised immediately; rotation is mandatory.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 6. DOCKER (6 topics)
  // =========================================================================
  {
    title: 'Docker',
    slug: 'docker',
    icon: 'docker',
    section: 'Containers & Orchestration',
    description: 'Container internals, multi-stage Dockerfiles, Compose, networking, volumes, security, and debugging.',
    topics: [
      makeTopic('Docker', {
        slug: 'docker-architecture-containers',
        title: 'Container internals, images & layer caching',
        difficulty: 'BEGINNER',
        estimatedMinutes: 75,
        summary: 'Understand Linux namespaces, cgroups, OverlayFS image layers, and build cache ordering.',
        outcome: 'Explain how containers differ from VMs and optimize Dockerfile instruction order for cache hits.',
        workedExample: 'docker history myapp:latest && docker inspect --format "{{.Config.User}}" myapp:latest',
        practiceExercise: 'Build a sample image twice — once copying all files before `npm ci`, and once copying `package*.json` first — and compare rebuild times.',
        expectedResult: 'Second layout reuses cached dependency layer in under 2 seconds.',
        troubleshootingHint: 'Use `.dockerignore` to keep `node_modules/`, `.git/`, and `.env` out of the build context.',
        reviewPrompt: 'Which two Linux kernel features provide container isolation and resource limits?',
        docTitle: 'Docker Overview & Architecture',
        docUrl: 'https://docs.docker.com/get-started/docker-overview/',
        gfgTitle: 'Docker Tutorial — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/docker-tutorial/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which two Linux kernel mechanisms power container process/network isolation and CPU/memory limits?',
            options: ['Namespaces and cgroups', 'BIOS and MBR', 'Cron and systemd', 'SSH and TLS'],
            correctAnswer: 'Namespaces and cgroups',
            explanation: 'Namespaces isolate PID/network/mount views; cgroups enforce CPU, memory, and I/O limits.',
          },
        ],
      }),
      makeTopic('Docker', {
        slug: 'dockerfiles-and-compose',
        title: 'Multi-stage Dockerfiles & Compose',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Build minimal non-root container images and orchestrate app + Postgres locally with Docker Compose.',
        outcome: 'Package a Node/Python web service with a healthcheck, non-root USER, and persistent Postgres volume.',
        workedExample: 'FROM node:22-alpine AS build ... FROM node:22-alpine\nUSER node\nHEALTHCHECK CMD wget -qO- http://127.0.0.1:3000/health || exit 1',
        practiceExercise: 'Write a 2-stage Dockerfile and compose.yml with internal network and named volume; verify data persists after `docker compose down && docker compose up -d`.',
        expectedResult: 'Slim final image running as non-root with surviving database data across container recreations.',
        troubleshootingHint: 'Put `COPY package*.json` and `npm ci` before `COPY . .` to maximize Docker layer cache hits.',
        reviewPrompt: 'Why does a multi-stage Dockerfile reduce both image size and attack surface?',
        docTitle: 'Docker Multi-stage Builds',
        docUrl: 'https://docs.docker.com/build/building/multi-stage/',
        gfgTitle: 'Docker Compose — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/docker-compose/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Why should production containers run as a non-root USER?',
            options: [
              'To limit blast radius if a container breakout or RCE occurs',
              'Because Docker cannot bind ports above 1024 as root',
              'To double CPU allocation automatically',
              'Because Alpine Linux has no root user',
            ],
            correctAnswer: 'To limit blast radius if a container breakout or RCE occurs',
            explanation: 'Running as a non-root user follows least privilege and reduces host compromise impact.',
          },
        ],
      }),
      makeTopic('Docker', {
        slug: 'docker-networking-and-dns',
        title: 'Docker networks, service DNS & port isolation',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Isolate databases on internal bridge networks and route traffic cleanly via embedded Docker DNS.',
        outcome: 'Connect a web proxy and API over a user-defined bridge while keeping Postgres unreachable from the host.',
        workedExample: 'docker network inspect homelab_net && docker exec web getent hosts api',
        practiceExercise: 'Create a Compose stack with two networks (`frontend` and `backend`) where only `api` bridges both and `postgres` has `expose` (no `ports`).',
        expectedResult: '`api` resolves `postgres:5432`, while `web` cannot reach `postgres` directly.',
        troubleshootingHint: 'User-defined bridge networks provide automatic container-name DNS; the legacy default `bridge` network does not.',
        reviewPrompt: 'What is the difference between `expose:` and `ports:` in Docker Compose?',
        docTitle: 'Docker Networking Overview',
        docUrl: 'https://docs.docker.com/engine/network/',
        gfgTitle: 'Docker Networking — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/basics-of-docker-networking/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'In Docker Compose, what is the difference between `expose: ["5432"]` and `ports: ["5432:5432"]`?',
            options: [
              '`expose` documents internal container ports without publishing them to the host; `ports` binds the host interface',
              '`expose` opens the port to the public internet automatically',
              'They are identical aliases',
              '`ports` only works on Swarm mode',
            ],
            correctAnswer: '`expose` documents internal container ports without publishing them to the host; `ports` binds the host interface',
            explanation: 'Keep databases on `expose` inside an internal network so they are never published on host interfaces.',
          },
        ],
      }),
      makeTopic('Docker', {
        slug: 'docker-volumes-and-persistence',
        title: 'Volumes, bind mounts & database persistence',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Choose between named volumes and bind mounts, manage UID/GID ownership, and back up stateful containers.',
        outcome: 'Dump and restore a PostgreSQL Docker volume cleanly without stopping the host.',
        workedExample: 'docker exec studyos-postgres pg_dump -U studyos studyos | gzip > backup.sql.gz',
        practiceExercise: 'Attach a named volume to a Postgres container, insert a row, recreate the container, and verify the row persists.',
        expectedResult: 'Data survives `docker compose down` (without `-v`) and recreations.',
        troubleshootingHint: 'Never run `docker compose down -v` in production — `-v` permanently deletes named volumes.',
        reviewPrompt: 'What happens if you run `docker compose down -v` against a production database stack?',
        docTitle: 'Docker Volumes Documentation',
        docUrl: 'https://docs.docker.com/engine/storage/volumes/',
        gfgTitle: 'Docker Volumes — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/what-is-docker-volume/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'What does the `-v` flag in `docker compose down -v` do?',
            options: [
              'Removes named volumes declared in the Compose file, deleting persisted data',
              'Enables verbose logging only',
              'Verifies container health before stopping',
              'Backs up volumes to `/tmp`',
            ],
            correctAnswer: 'Removes named volumes declared in the Compose file, deleting persisted data',
            explanation: 'Use plain `docker compose down` for routine restarts; `-v` wipes named volumes.',
          },
        ],
      }),
      makeTopic('Docker', {
        slug: 'docker-security-and-hardening',
        title: 'Container security, scanning & minimal images',
        difficulty: 'ADVANCED',
        estimatedMinutes: 90,
        summary: 'Harden containers with non-root users, read-only filesystems, dropped capabilities, and Trivy vulnerability scans.',
        outcome: 'Scan a container image with Trivy, drop Linux capabilities (`cap_drop: [ALL]`), and pin base image digests.',
        workedExample: 'docker run --read-only --cap-drop=ALL --security-opt=no-new-privileges:true myapp:1.0',
        practiceExercise: 'Audit a Dockerfile for root execution, secrets in ENV/ARG layers, and unpinned `latest` base tags.',
        expectedResult: 'Hardened Dockerfile passing vulnerability scan with zero embedded secrets.',
        troubleshootingHint: 'Never pass secrets via Docker `ARG` — build args are visible in `docker history`!',
        reviewPrompt: 'Why is mounting `/var/run/docker.sock` read-write into an untrusted container equivalent to giving it root on the host?',
        docTitle: 'Docker Security Best Practices',
        docUrl: 'https://docs.docker.com/engine/security/',
        gfgTitle: 'Docker Security Best Practices — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/docker-security-best-practices/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'A developer passes `DATABASE_PASSWORD` as a Docker build `ARG` so migrations run during `docker build`. Why is this a critical security flaw?',
            correctAnswer: 'Build ARGs are baked into image layer metadata and visible via `docker history`; secrets must be injected at runtime or via BuildKit `--mount=type=secret`, and migrations should run at deploy/startup, not image build.',
            explanation: 'Anyone who pulls the image can read build-time ARGs from the image manifest/history.',
          },
        ],
      }),
      makeTopic('Docker', {
        slug: 'docker-debugging-and-logging',
        title: 'Container logs, healthchecks & debugging',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Bound container JSON log sizes, inspect OOM exits (`Exit 137`), and debug unhealthy containers cleanly.',
        outcome: 'Diagnose Exit 137 vs Exit 1 vs unhealthy healthcheck using `docker inspect` and `docker logs`.',
        workedExample: 'docker inspect --format "{{.State.OOMKilled}} {{.State.ExitCode}}" myapp && docker logs --tail 50 myapp',
        practiceExercise: 'Configure `json-file` log rotation (`max-size: 10m`, `max-file: 3`) in Compose and inspect healthcheck output with `docker inspect`.',
        expectedResult: 'Bounded disk logs and clear visibility into container exit reasons.',
        troubleshootingHint: 'Without `max-size` log rotation, chatty containers can silently fill `/` disk space over months.',
        reviewPrompt: 'What does container exit code `137` typically indicate?',
        docTitle: 'Docker Logging Drivers',
        docUrl: 'https://docs.docker.com/engine/logging/configure/',
        gfgTitle: 'Docker Logs Command — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/docker-logs/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'A container exits repeatedly with exit code `137`. What does exit code 137 signify?',
            options: [
              'SIGKILL (128 + 9), commonly triggered by the Linux OOM killer exceeding memory limits',
              'Missing Dockerfile entrypoint',
              'DNS lookup timeout',
              'Graceful shutdown via SIGTERM',
            ],
            correctAnswer: 'SIGKILL (128 + 9), commonly triggered by the Linux OOM killer exceeding memory limits',
            explanation: '128 + 9 (SIGKILL) = 137; check `docker inspect` for `OOMKilled: true`.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 7. KUBERNETES (7 topics)
  // =========================================================================
  {
    title: 'Kubernetes',
    slug: 'kubernetes',
    icon: 'kubernetes',
    section: 'Containers & Orchestration',
    description: 'Control plane, Pods, Deployments, Services, ConfigMaps/Secrets, Ingress, storage, RBAC, and Helm.',
    topics: [
      makeTopic('Kubernetes', {
        slug: 'k8s-architecture-and-pods',
        title: 'Control plane, nodes & Pod lifecycle',
        difficulty: 'BEGINNER',
        estimatedMinutes: 90,
        summary: 'Understand kube-apiserver, etcd, scheduler, controller-manager, kubelet, and Pod phases.',
        outcome: 'Trace every component involved from `kubectl apply` to a container starting on a worker node.',
        workedExample: 'kubectl get nodes -o wide && kubectl get pods -A',
        practiceExercise: 'Trace what happens if `kube-scheduler` stops: existing Pods keep running, while new Pending Pods cannot be assigned to nodes.',
        expectedResult: 'Accurate component diagram showing control plane vs data plane failure impact.',
        troubleshootingHint: 'If a Pod stays `Pending`, run `kubectl describe pod <name>` and check the Events section for scheduling constraints.',
        reviewPrompt: 'What happens to already-running Pods if the Kubernetes control plane API server briefly restarts?',
        docTitle: 'Kubernetes Components',
        docUrl: 'https://kubernetes.io/docs/concepts/overview/components/',
        gfgTitle: 'Kubernetes Architecture — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/kubernetes-architecture/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which Kubernetes component stores the entire cluster desired and observed state as a distributed key-value store?',
            options: ['etcd', 'kube-proxy', 'CoreDNS', 'kube-scheduler'],
            correctAnswer: 'etcd',
            explanation: 'etcd is the consistent backing store accessed exclusively via kube-apiserver.',
          },
        ],
      }),
      makeTopic('Kubernetes', {
        slug: 'k8s-deployments-services',
        title: 'Deployments, Services & health probes',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 105,
        summary: 'Deploy stateless workloads with readiness/liveness probes and expose them via ClusterIP Services.',
        outcome: 'Roll out a Deployment on a local cluster (kind/k3s), perform a zero-downtime update, and roll back.',
        workedExample: 'kubectl apply -f deployment.yaml && kubectl rollout status deploy/web && kubectl rollout undo deploy/web',
        practiceExercise: 'Create a 2-replica Deployment with readinessProbe and resource requests/limits on kind or k3s, then break the probe and diagnose via `kubectl describe pod`.',
        expectedResult: 'Traffic stops routing to unready pods without killing healthy replicas.',
        troubleshootingHint: 'Always inspect `kubectl describe pod <name>` and `kubectl logs <name> --previous` for CrashLoopBackOff.',
        reviewPrompt: 'How do readiness probes differ from liveness probes in Kubernetes?',
        docTitle: 'Kubernetes Liveness, Readiness & Startup Probes',
        docUrl: 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/',
        gfgTitle: 'Kubernetes Deployment — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/kubernetes-deployment/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'What happens when a Pod fails its readinessProbe?',
            options: [
              'It is removed from Service endpoints until it passes again, without immediately restarting the container',
              'The node is cordoned and drained',
              'The container is immediately killed and deleted permanently',
              'Its PersistentVolume is formatted',
            ],
            correctAnswer: 'It is removed from Service endpoints until it passes again, without immediately restarting the container',
            explanation: 'Readiness controls traffic routing; liveness controls container restarts.',
          },
        ],
      }),
      makeTopic('Kubernetes', {
        slug: 'k8s-configmaps-and-secrets',
        title: 'ConfigMaps, Secrets & env injection',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Decouple runtime config and credentials from container images using ConfigMaps, Secrets, and External Secrets.',
        outcome: 'Mount a ConfigMap as files vs environment variables and understand why base64 Secrets are not encrypted.',
        workedExample: 'kubectl create configmap app-cfg --from-literal=LOG_LEVEL=info --dry-run=client -o yaml',
        practiceExercise: 'Mount a ConfigMap as a volume and observe automatic propagation vs `envFrom` (which requires a Pod restart).',
        expectedResult: 'Clear understanding of ConfigMap refresh semantics and etcd encryption at rest.',
        troubleshootingHint: 'Kubernetes Secrets are only base64-encoded by default — enable etcd encryption at rest and use External Secrets / Sealed Secrets in Git.',
        reviewPrompt: 'Does updating a ConfigMap automatically update environment variables inside already-running Pods?',
        docTitle: 'Kubernetes Secrets & ConfigMaps',
        docUrl: 'https://kubernetes.io/docs/concepts/configuration/secret/',
        gfgTitle: 'Kubernetes ConfigMap — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/kubernetes-configmap/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'When you update a ConfigMap key that a Pod consumes via `envFrom`, when does the running container see the new value?',
            options: [
              'Only after the Pod is recreated/restarted',
              'Instantly in memory without restart',
              'After 60 seconds automatically',
              'Never, even after restart',
            ],
            correctAnswer: 'Only after the Pod is recreated/restarted',
            explanation: 'Process environment variables are fixed at container start; volume-mounted ConfigMaps sync dynamically (unless using `subPath`).',
          },
        ],
      }),
      makeTopic('Kubernetes', {
        slug: 'k8s-ingress-and-networking',
        title: 'Services, Ingress, Gateway API & CoreDNS',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Route external HTTP/HTTPS traffic via Ingress controllers and debug internal `<svc>.<ns>.svc.cluster.local` DNS.',
        outcome: 'Trace traffic from client -> LoadBalancer -> Ingress Controller -> Service -> Pod IP.',
        workedExample: 'kubectl get ingress,svc,endpoints -n prod',
        practiceExercise: 'Create an Ingress routing `/api` to `api-svc` and `/` to `web-svc`, and verify matching Service Endpoints.',
        expectedResult: 'Non-empty Endpoints slice matching healthy Pod IPs.',
        troubleshootingHint: 'If a Service returns 503 or connection refused, check `kubectl get endpoints <svc>` — mismatched label selectors produce empty endpoints.',
        reviewPrompt: 'Why would `kubectl get endpoints my-svc` show `<none>` even when Pods are Running?',
        docTitle: 'Kubernetes Ingress Concepts',
        docUrl: 'https://kubernetes.io/docs/concepts/services-networking/ingress/',
        gfgTitle: 'Kubernetes Ingress — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/what-is-kubernetes-ingress/',
        questions: [
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'MEDIUM',
            prompt: 'Your Deployment has 3 Running Pods, but curling the ClusterIP Service fails and `kubectl get endpoints my-svc` is empty. What are the two most likely causes?',
            correctAnswer: 'Either the Service selector labels do not match the Pod template labels, or the Pods are failing their readinessProbe.',
            explanation: 'Endpoints only include Pods that match the Service selector AND pass readiness.',
          },
        ],
      }),
      makeTopic('Kubernetes', {
        slug: 'k8s-storage-pv-pvc-statefulsets',
        title: 'PVs, PVCs, StorageClasses & StatefulSets',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Provision dynamic persistent storage for databases using StorageClasses, PVCs, and ordered StatefulSets.',
        outcome: 'Compare Deployment vs StatefulSet network identity and volume claim templates.',
        workedExample: 'kubectl get sc,pv,pvc -n data',
        practiceExercise: 'Inspect a StatefulSet manifest with `volumeClaimTemplates` and explain why `reclaimPolicy: Retain` matters for production databases.',
        expectedResult: 'Clear understanding of stable Pod ordinals (`db-0`, `db-1`) and PVC lifecycle.',
        troubleshootingHint: 'A PVC stuck in `Pending` with `WaitForFirstConsumer` is normal until a Pod using it is scheduled.',
        reviewPrompt: 'What is the difference between `Delete` and `Retain` PersistentVolume reclaim policies?',
        docTitle: 'Kubernetes Persistent Volumes',
        docUrl: 'https://kubernetes.io/docs/concepts/storage/persistent-volumes/',
        gfgTitle: 'Kubernetes Persistent Volumes — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/kubernetes-volumes/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Why are databases in Kubernetes deployed as StatefulSets rather than Deployments?',
            options: [
              'StatefulSets provide stable Pod hostnames, ordered startup/scaling, and dedicated persistent volumes per replica',
              'Deployments cannot mount any volumes',
              'StatefulSets bypass kube-scheduler',
              'StatefulSets automatically replicate SQL schemas without database config',
            ],
            correctAnswer: 'StatefulSets provide stable Pod hostnames, ordered startup/scaling, and dedicated persistent volumes per replica',
            explanation: 'Each StatefulSet Pod gets a stable ordinal identity (`pod-0`) and its own bound PVC.',
          },
        ],
      }),
      makeTopic('Kubernetes', {
        slug: 'k8s-rbac-and-network-policies',
        title: 'RBAC, ServiceAccounts & NetworkPolicies',
        difficulty: 'ADVANCED',
        estimatedMinutes: 90,
        summary: 'Enforce least-privilege API access with Roles/RoleBindings and default-deny Pod-to-Pod NetworkPolicies.',
        outcome: 'Create a read-only namespace Role and test permissions with `kubectl auth can-i`.',
        workedExample: 'kubectl auth can-i get secrets --as=system:serviceaccount:app:readonly -n app',
        practiceExercise: 'Write a default-deny ingress NetworkPolicy and an allow rule permitting only `app=api` Pods to reach `app=postgres` on TCP 5432.',
        expectedResult: '`kubectl auth can-i` confirms least privilege and DB port is isolated to API Pods only.',
        troubleshootingHint: 'NetworkPolicies require a CNI plugin that enforces them (e.g., Calico, Cilium); default Flannel ignores NetworkPolicies.',
        reviewPrompt: 'What is the difference between a `Role` and a `ClusterRole`?',
        docTitle: 'Kubernetes RBAC Authorization',
        docUrl: 'https://kubernetes.io/docs/reference/access-authn-authz/rbac/',
        gfgTitle: 'Kubernetes RBAC — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/how-to-use-kubernetes-rbac-role-based-access-control/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'You applied a default-deny ingress NetworkPolicy in `prod`, yet unrelated Pods can still curl `prod` services. What is the first thing to verify?',
            correctAnswer: 'Verify whether the cluster CNI plugin actually enforces NetworkPolicies (e.g., Cilium/Calico vs Flannel) and check that `podSelector` and `policyTypes: [Ingress]` match the target Pods.',
            explanation: 'Kubernetes accepts NetworkPolicy YAML even when the CNI does not implement policy enforcement.',
          },
        ],
      }),
      makeTopic('Kubernetes', {
        slug: 'k8s-helm-and-kustomize',
        title: 'Helm charts & Kustomize overlays',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Package reusable applications with Helm and manage per-environment overlays cleanly with Kustomize.',
        outcome: 'Render manifests with `helm template` and `kubectl kustomize` before ever applying to a cluster.',
        workedExample: 'helm upgrade --install app ./chart -f values-prod.yaml --atomic --dry-run',
        practiceExercise: 'Create a `base/` + `overlays/staging` + `overlays/prod` Kustomize tree and compare rendered YAML with `kubectl kustomize`.',
        expectedResult: 'Clean environment diffs without copy-pasting full manifests.',
        troubleshootingHint: 'Use `helm diff` or `helm template` in CI to inspect exact manifest changes prior to rollout.',
        reviewPrompt: 'When would you choose Kustomize overlays over Helm templates (or combine both)?',
        docTitle: 'Helm Official Documentation',
        docUrl: 'https://helm.sh/docs/',
        gfgTitle: 'What is Helm in Kubernetes — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/helm-101-an-introduction-to-package-manager-for-kubernetes/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'What does `helm upgrade --atomic` do if the release fails to become ready within the timeout?',
            options: [
              'Automatically rolls back to the previous working release revision',
              'Deletes the entire Kubernetes namespace',
              'Forces pods to skip readiness checks',
              'Upgrades Helm CLI itself',
            ],
            correctAnswer: 'Automatically rolls back to the previous working release revision',
            explanation: '`--atomic` waits for readiness and automatically rolls back on failure.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 8. TERRAFORM (5 topics)
  // =========================================================================
  {
    title: 'Terraform',
    slug: 'terraform',
    icon: 'terraform',
    section: 'Infrastructure as Code',
    description: 'HCL syntax, providers, state & locking, modules, `for_each`, imports, and CI drift detection.',
    topics: [
      makeTopic('Terraform', {
        slug: 'terraform-hcl-providers-resources',
        title: 'HCL syntax, providers, resources & data sources',
        difficulty: 'BEGINNER',
        estimatedMinutes: 75,
        summary: 'Declare infrastructure resources, query existing resources via `data` blocks, and pin provider versions.',
        outcome: 'Write a validated HCL configuration with `.terraform.lock.hcl` version constraints.',
        workedExample: 'terraform init && terraform fmt -check && terraform validate',
        practiceExercise: 'Create a Terraform config with `required_providers`, input variables with `validation {}`, and outputs.',
        expectedResult: '`terraform validate` passes and `.terraform.lock.hcl` locks provider checksums.',
        troubleshootingHint: 'Commit `.terraform.lock.hcl` to Git, but never commit `.terraform/` cache binaries or `.tfstate`.',
        reviewPrompt: 'What is the difference between a `resource` block and a `data` block in Terraform?',
        docTitle: 'Terraform Configuration Language',
        docUrl: 'https://developer.hashicorp.com/terraform/language',
        gfgTitle: 'Terraform Tutorial — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/what-is-terraform/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'In Terraform, what is the purpose of a `data` source block?',
            options: [
              'Read attributes of existing infrastructure without managing or destroying it',
              'Create a new database table',
              'Delete unmanaged cloud resources',
              'Store plaintext secrets in Git',
            ],
            correctAnswer: 'Read attributes of existing infrastructure without managing or destroying it',
            explanation: 'Data sources perform read-only lookups (e.g., latest Ubuntu AMI or existing VPC ID).',
          },
        ],
      }),
      makeTopic('Terraform', {
        slug: 'terraform-state-and-modules',
        title: 'State management, plans & reusable modules',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Author declarative infrastructure using variables, outputs, modules, and saved execution plans.',
        outcome: 'Run `terraform init`, `plan -out`, `apply`, and `destroy` safely using reusable module boundaries.',
        workedExample: 'terraform fmt -check && terraform validate && terraform plan -out=tfplan',
        practiceExercise: 'Create a small Terraform module with input validation that provisions local or Docker resources, inspect state, and clean up.',
        expectedResult: 'Clean plan showing exact additions/destructions with zero unexpected drift.',
        troubleshootingHint: 'Never commit `terraform.tfstate` or `.tfvars` containing secrets to Git.',
        reviewPrompt: 'Why is state locking essential when a team shares Terraform remote state?',
        docTitle: 'Terraform State & Modules',
        docUrl: 'https://developer.hashicorp.com/terraform/language/state',
        gfgTitle: 'Terraform State — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/terraform-state-file/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Why should you save a plan with `terraform plan -out=tfplan` in CI/CD?',
            options: [
              'So `terraform apply tfplan` executes the exact reviewed diff rather than re-evaluating changed state',
              'Because Terraform cannot run apply without a binary file',
              'To encrypt provider credentials in Git',
              'To skip state locking',
            ],
            correctAnswer: 'So `terraform apply tfplan` executes the exact reviewed diff rather than re-evaluating changed state',
            explanation: 'Applying a saved plan guarantees the changes executed match what was reviewed and approved.',
          },
        ],
      }),
      makeTopic('Terraform', {
        slug: 'terraform-remote-backend-locking',
        title: 'Remote backends, state locking & workspaces',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Configure encrypted S3/remote state with locking and isolate dev/staging/prod blast radii cleanly.',
        outcome: 'Explain why separate state files/directories per environment reduce production blast radius.',
        workedExample: 'backend "s3" { bucket = "org-tfstate" key = "prod/network/terraform.tfstate" encrypt = true use_lockfile = true }',
        practiceExercise: 'Design a remote backend layout separating networking, database, and app layers with state locking.',
        expectedResult: 'Encrypted, versioned remote state with isolated blast radius per layer.',
        troubleshootingHint: 'Only run `terraform force-unlock` after verifying no teammate or CI pipeline is actively running `apply`.',
        reviewPrompt: 'What can happen if two CI jobs run `terraform apply` simultaneously without state locking?',
        docTitle: 'Terraform Backend Configuration',
        docUrl: 'https://developer.hashicorp.com/terraform/language/backend',
        gfgTitle: 'Terraform Workspaces — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/how-to-manage-multiple-environments-with-terraform/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'A CI job timed out mid-apply and left the remote state locked. What steps do you take before running `terraform force-unlock`?',
            correctAnswer: 'Confirm no CI runner or engineer is still executing apply, inspect cloud resources and state version history for partial updates, unlock with the exact Lock ID, then run `terraform plan` to reconcile.',
            explanation: 'Blindly force-unlocking while an apply is still running corrupts state and duplicates resources.',
          },
        ],
      }),
      makeTopic('Terraform', {
        slug: 'terraform-loops-imports-lifecycle',
        title: 'for_each, lifecycle rules & import blocks',
        difficulty: 'ADVANCED',
        estimatedMinutes: 90,
        summary: 'Avoid index-shift destructions with `for_each`, protect stateful resources with `prevent_destroy`, and adopt existing infra via `import`.',
        outcome: 'Explain why `for_each` is safer than `count` for maps/lists of subnets or IAM users.',
        workedExample: 'lifecycle {\n  prevent_destroy = true\n  create_before_destroy = true\n}',
        practiceExercise: 'Refactor a `count`-indexed list of resources into a `for_each` map and practice adding a declarative `import {}` block.',
        expectedResult: 'Removing a middle item destroys only that key instead of cascading replacements.',
        troubleshootingHint: 'Use `moved {}` blocks when refactoring resource addresses so Terraform updates state without recreating production resources.',
        reviewPrompt: 'Why does removing the first element of a `count` list cause Terraform to recreate all subsequent resources?',
        docTitle: 'Terraform Meta-Arguments (for_each & lifecycle)',
        docUrl: 'https://developer.hashicorp.com/terraform/language/meta-arguments/for_each',
        gfgTitle: 'Terraform Modules — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/modules-block-in-terraform/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'HARD',
            prompt: 'Why is `for_each` generally preferred over `count` when creating multiple named subnets or IAM users?',
            options: [
              'Resources are keyed by stable map keys so removing one entry does not shift indexes and recreate other resources',
              '`count` is deprecated and removed in Terraform',
              '`for_each` skips API rate limits',
              '`for_each` does not store resources in state',
            ],
            correctAnswer: 'Resources are keyed by stable map keys so removing one entry does not shift indexes and recreate other resources',
            explanation: 'List index shifts with `count` force replacement of all subsequent items.',
          },
        ],
      }),
      makeTopic('Terraform', {
        slug: 'terraform-ci-drift-policy',
        title: 'Drift detection, policy-as-code & CI reviews',
        difficulty: 'ADVANCED',
        estimatedMinutes: 75,
        summary: 'Catch out-of-band console edits with scheduled `plan -detailed-exitcode` and enforce security policies with Checkov/OPA.',
        outcome: 'Set up an automated drift check job and static IaC security lint.',
        workedExample: 'terraform plan -detailed-exitcode  # 0=no changes, 1=error, 2=drift detected',
        practiceExercise: 'Run static policy checks (e.g. Checkov/tflint) against a sample Terraform module and fix flagged overly permissive security groups.',
        expectedResult: 'Zero high-severity IaC misconfigurations and automated drift alert signal.',
        troubleshootingHint: 'Remember exit code `2` from `-detailed-exitcode` means drift/changes exist, not a syntax crash (`1`).',
        reviewPrompt: 'How do you handle legitimate drift caused by an emergency manual hotfix in AWS Console?',
        docTitle: 'Terraform Drift Detection & Refresh-Only',
        docUrl: 'https://developer.hashicorp.com/terraform/tutorials/state/resource-drift',
        gfgTitle: 'Infrastructure as Code (IaC) — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/what-is-infrastructure-as-code-iac/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'With `terraform plan -detailed-exitcode`, what does exit code `2` indicate?',
            options: ['Plan succeeded and there is a non-empty diff (drift or pending changes)', 'Syntax error in HCL', 'Authentication failed', 'No changes needed'],
            correctAnswer: 'Plan succeeded and there is a non-empty diff (drift or pending changes)',
            explanation: '0 = clean/no diff, 1 = error, 2 = changes/drift detected.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 9. ANSIBLE (4 topics)
  // =========================================================================
  {
    title: 'Ansible',
    slug: 'ansible',
    icon: 'bash',
    section: 'Infrastructure as Code',
    description: 'Inventories, idempotent playbooks, roles, Jinja2 templates, handlers, and Ansible Vault.',
    topics: [
      makeTopic('Ansible', {
        slug: 'ansible-inventory-and-adhoc',
        title: 'Inventories, SSH vars & ad-hoc commands',
        difficulty: 'BEGINNER',
        estimatedMinutes: 60,
        summary: 'Organize hosts into INI/YAML inventories and run safe agentless checks over SSH.',
        outcome: 'Ping grouped hosts and gather facts with `ansible -m ping` and `ansible -m setup`.',
        workedExample: 'ansible webservers -i inventory.yml -m ping',
        practiceExercise: 'Write an `inventory.yml` grouping `web` and `db` hosts with `group_vars/` and verify connectivity with `ansible-inventory --graph`.',
        expectedResult: 'Structured inventory graph with zero hardcoded passwords.',
        troubleshootingHint: 'Ansible is agentless over SSH — if a host fails unreachable, test plain `ssh` first.',
        reviewPrompt: 'Why is Ansible described as agentless and push-based?',
        docTitle: 'Ansible How to Build Your Inventory',
        docUrl: 'https://docs.ansible.com/ansible/latest/inventory_guide/intro_inventory.html',
        gfgTitle: 'Ansible Tutorial — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/introduction-to-ansible-and-its-architecture-components/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'What transport does Ansible use by default to manage Linux target nodes?',
            options: ['SSH (agentless)', 'A proprietary kernel module', 'FTP', 'SNMP'],
            correctAnswer: 'SSH (agentless)',
            explanation: 'Ansible connects over standard OpenSSH and executes temporary Python modules without a permanent daemon.',
          },
        ],
      }),
      makeTopic('Ansible', {
        slug: 'ansible-idempotent-playbooks',
        title: 'Idempotent playbooks, roles & handlers',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Automate server hardening and Nginx configuration idempotently across Ubuntu hosts.',
        outcome: 'Run an Ansible playbook twice against a local VM and achieve `changed=0` on the second run.',
        workedExample: 'ansible-playbook -i inventory.ini site.yml --check --diff',
        practiceExercise: 'Write a playbook that installs Nginx, deploys a template config, and triggers a `Restart nginx` handler only when the config changes.',
        expectedResult: 'First run reports `changed`, second run reports `ok` with `changed=0`.',
        troubleshootingHint: 'Prefer native modules (`apt`, `template`, `lineinfile`) over `shell`/`command` to preserve idempotency.',
        reviewPrompt: 'When does an Ansible handler execute?',
        docTitle: 'Ansible Playbooks Documentation',
        docUrl: 'https://docs.ansible.com/ansible/latest/playbook_guide/playbooks_intro.html',
        gfgTitle: 'Ansible Playbooks — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/ansible-playbooks/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'What indicates an Ansible playbook is idempotent?',
            options: [
              'Running it a second time with no desired-state changes results in changed=0',
              'It restarts all services on every execution',
              'It uses shell scripts instead of modules',
              'It requires root password prompts every run',
            ],
            correctAnswer: 'Running it a second time with no desired-state changes results in changed=0',
            explanation: 'Idempotency means repeated runs converge to the same state without unnecessary changes.',
          },
        ],
      }),
      makeTopic('Ansible', {
        slug: 'ansible-templates-vars-roles',
        title: 'Jinja2 templates, variables & reusable roles',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Render dynamic config files via Jinja2 `.j2` templates and organize playbooks into clean Ansible Roles.',
        outcome: 'Build a reusable `nginx` role with `defaults/`, `tasks/`, `templates/`, and `handlers/`.',
        workedExample: 'ansible-galaxy role init roles/nginx',
        practiceExercise: 'Create a Jinja2 Nginx virtual host template parameterized by `server_name` and `upstream_port`, and validate with `--check --diff`.',
        expectedResult: 'Clean generated config matching host variables.',
        troubleshootingHint: 'Keep safe defaults in `roles/<role>/defaults/main.yml` (lowest precedence) so inventories can override cleanly.',
        reviewPrompt: 'What is the precedence difference between `defaults/main.yml` and `vars/main.yml` in an Ansible role?',
        docTitle: 'Ansible Roles Guide',
        docUrl: 'https://docs.ansible.com/ansible/latest/playbook_guide/playbooks_reuse_roles.html',
        gfgTitle: 'Ansible Roles — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/ansible-roles/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'In an Ansible role, where should overridable default variables be placed?',
            options: ['defaults/main.yml', 'vars/main.yml', 'handlers/main.yml', 'meta/main.yml'],
            correctAnswer: 'defaults/main.yml',
            explanation: 'Role `defaults` have the lowest variable precedence, making them easy to override per environment.',
          },
        ],
      }),
      makeTopic('Ansible', {
        slug: 'ansible-vault-and-secrets',
        title: 'Ansible Vault & secret management',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 60,
        summary: 'Encrypt sensitive variables at rest with `ansible-vault` and prevent secret leakage in logs via `no_log: true`.',
        outcome: 'Encrypt a `vault.yml` file and run a playbook cleanly using `--vault-password-file`.',
        workedExample: 'ansible-vault encrypt group_vars/prod/vault.yml && ansible-playbook site.yml --ask-vault-pass',
        practiceExercise: 'Encrypt a sample secret variable with `ansible-vault encrypt_string` and add `no_log: true` to the task consuming it.',
        expectedResult: 'Encrypted YAML safe for Git with secret values hidden from playbook stdout.',
        troubleshootingHint: 'Never commit the vault password file to Git; pass it via CI secret or `--ask-vault-pass`.',
        reviewPrompt: 'Why should tasks handling API keys or DB passwords include `no_log: true`?',
        docTitle: 'Protecting Sensitive Data with Ansible Vault',
        docUrl: 'https://docs.ansible.com/ansible/latest/vault_guide/index.html',
        gfgTitle: 'Ansible Vault — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/what-is-ansible-vault/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Which task attribute prevents Ansible from printing sensitive parameters to stdout/CI logs?',
            options: ['no_log: true', 'silent: true', 'vault: hide', 'ignore_errors: true'],
            correctAnswer: 'no_log: true',
            explanation: '`no_log: true` censors task input/output from Ansible logs.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 10. JENKINS (4 topics)
  // =========================================================================
  {
    title: 'Jenkins',
    slug: 'jenkins',
    icon: 'jenkins',
    section: 'CI/CD & GitOps',
    description: 'Controller/agent architecture, Declarative Jenkinsfiles, credentials binding, and shared libraries.',
    topics: [
      makeTopic('Jenkins', {
        slug: 'jenkins-architecture-agents',
        title: 'Controller/agent architecture & build isolation',
        difficulty: 'BEGINNER',
        estimatedMinutes: 60,
        summary: 'Separate the Jenkins controller from ephemeral build agents to improve security and scalability.',
        outcome: 'Explain why builds should never run on the Jenkins controller node.',
        workedExample: 'agent { label "linux-docker" }',
        practiceExercise: 'Document a Jenkins controller + Docker agent topology with 0 executors on the controller.',
        expectedResult: 'Clean architecture separating UI/credentials controller from isolated build workspaces.',
        troubleshootingHint: 'Set controller executors to `0` so untrusted PR code cannot read `$JENKINS_HOME` directly.',
        reviewPrompt: 'Why is setting controller executors to 0 a standard Jenkins security practice?',
        docTitle: 'Jenkins Managing Nodes & Agents',
        docUrl: 'https://www.jenkins.io/doc/book/managing/nodes/',
        gfgTitle: 'Jenkins Tutorial — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/jenkins-tutorial/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Why should Jenkins pipelines run on dedicated agents rather than the controller node?',
            options: [
              'To isolate build workloads from `$JENKINS_HOME` secrets and allow horizontal scaling',
              'Because the controller cannot run Linux commands',
              'Because agents do not require Git',
              'To bypass credentials binding',
            ],
            correctAnswer: 'To isolate build workloads from `$JENKINS_HOME` secrets and allow horizontal scaling',
            explanation: 'Running builds on the controller exposes credentials and risks crashing the controller.',
          },
        ],
      }),
      makeTopic('Jenkins', {
        slug: 'jenkins-declarative-pipelines',
        title: 'Declarative Jenkinsfiles & stages',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Define lint, test, build, and archive stages in source-controlled Jenkinsfiles.',
        outcome: 'Author a Declarative Pipeline with `agent`, `stages`, `post { always { ... } }`, and masked credentials.',
        workedExample: 'pipeline { agent any stages { stage("Test") { steps { sh "npm test" } } } }',
        practiceExercise: 'Draft a Jenkinsfile for a Node app that runs tests in a Docker agent and publishes JUnit XML reports in a `post` block.',
        expectedResult: 'Valid pipeline syntax with clear stage boundaries and test report archiving.',
        troubleshootingHint: 'Always wrap secrets with `credentials()` so Jenkins masks them from console output.',
        reviewPrompt: 'What is the advantage of storing a Jenkinsfile in the application repository?',
        docTitle: 'Jenkins Pipeline Syntax',
        docUrl: 'https://www.jenkins.io/doc/book/pipeline/syntax/',
        gfgTitle: 'What is Jenkins Pipeline — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/introduction-to-jenkins-pipeline-as-code-jenkinsfile/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which Jenkinsfile block runs cleanup or notifications regardless of stage outcome?',
            options: ['post { always { ... } }', 'options { retry }', 'triggers { cron }', 'environment { ... }'],
            correctAnswer: 'post { always { ... } }',
            explanation: 'The `post { always }` section executes after pipeline stages finish, whether they pass or fail.',
          },
        ],
      }),
      makeTopic('Jenkins', {
        slug: 'jenkins-credentials-and-webhooks',
        title: 'Credentials binding, webhooks & multibranch',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Trigger multibranch pipelines on PRs via GitHub webhooks and inject secrets safely with `withCredentials`.',
        outcome: 'Write a Groovy `sh` step using single quotes around `$SECRET` to prevent Groovy string interpolation leaks.',
        workedExample: 'withCredentials([string(credentialsId: "api-key", variable: "API_KEY")]) {\n  sh \'curl -H "Authorization: Bearer $API_KEY" https://api.example.com\'\n}',
        practiceExercise: 'Explain why double-quoted Groovy strings (`sh "echo $API_KEY"`) risk leaking credentials compared to single-quoted shell expansion.',
        expectedResult: 'Safe Groovy credential handling with automatic console masking.',
        troubleshootingHint: 'Always use single quotes in `sh \'...\'` when referencing credentials bound as environment variables.',
        reviewPrompt: 'Why is `sh "curl -H $TOKEN ..."` dangerous in a Jenkinsfile?',
        docTitle: 'Jenkins Handling Credentials',
        docUrl: 'https://www.jenkins.io/doc/book/pipeline/jenkinsfile/#handling-credentials',
        gfgTitle: 'Jenkins Architecture — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/jenkins-master-and-slave-configuration-using-aws-ec2-instance/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'In a Jenkinsfile `withCredentials` block, why should you write `sh \'./deploy.sh "$TOKEN"\'` (single quotes) instead of `sh "./deploy.sh ${TOKEN}"` (double quotes)?',
            correctAnswer: 'Double quotes trigger Groovy string interpolation, which embeds the raw secret into the command line string (visible in process args/logs and Jenkins security warnings), whereas single quotes let the shell expand the masked environment variable safely.',
            explanation: 'Groovy interpolation bypasses safe shell env variable handling and exposes secrets.',
          },
        ],
      }),
      makeTopic('Jenkins', {
        slug: 'jenkins-shared-libraries',
        title: 'Shared libraries & Docker-based agents',
        difficulty: 'ADVANCED',
        estimatedMinutes: 75,
        summary: 'Eliminate duplicated Jenkinsfiles across microservices using versioned Shared Libraries (`vars/`).',
        outcome: 'Design a shared `buildAndPushDocker()` helper pinned to a Git tag (`@Library("devops-lib@v2")`).',
        workedExample: '@Library("devops-lib@v2.1.0") _\nstandardNodePipeline(nodeVersion: "22")',
        practiceExercise: 'Sketch a shared library repository layout (`vars/`, `src/`, `resources/`) for 10 services sharing lint/test/build stages.',
        expectedResult: 'Single source of truth for CI logic with pinned semver tags.',
        troubleshootingHint: 'Pin shared libraries to explicit tags rather than `@main` in production pipelines so library changes do not break all builds unexpectedly.',
        reviewPrompt: 'Why should production Jenkinsfiles pin shared libraries to immutable tags?',
        docTitle: 'Jenkins Extending with Shared Libraries',
        docUrl: 'https://www.jenkins.io/doc/book/pipeline/shared-libraries/',
        gfgTitle: 'CI/CD Pipeline — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/what-is-ci-cd/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'In a Jenkins Shared Library repository, which directory holds globally callable pipeline step files like `buildApp.groovy`?',
            options: ['vars/', 'bin/', 'stages/', 'agents/'],
            correctAnswer: 'vars/',
            explanation: 'Groovy scripts in `vars/` expose global variables/steps directly to Jenkinsfiles.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 11. GITLAB CI/CD (4 topics)
  // =========================================================================
  {
    title: 'GitLab CI/CD',
    slug: 'gitlab-cicd',
    icon: 'git',
    section: 'CI/CD & GitOps',
    description: '`.gitlab-ci.yml` pipelines, runners, caching vs artifacts, rules, environments, and DevSecOps.',
    topics: [
      makeTopic('GitLab CI/CD', {
        slug: 'gitlab-ci-pipelines',
        title: 'GitLab CI stages, caching & artifacts',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Design fast GitLab pipelines using dependency caching, job artifacts, and branch rules.',
        outcome: 'Distinguish when to use `cache` vs `artifacts` and configure manual production approval.',
        workedExample: 'build:\n  stage: build\n  artifacts:\n    paths: [dist/]\n    expire_in: 1 week',
        practiceExercise: 'Write a `.gitlab-ci.yml` with test, build, and manual deploy stages using `rules:` to restrict deploy to `main`.',
        expectedResult: 'Pipeline config passes GitLab CI lint with clean artifact handoff.',
        troubleshootingHint: 'Use `artifacts` to pass build outputs between stages; `cache` is best-effort for package caches.',
        reviewPrompt: 'Why shouldn’t you rely on GitLab `cache` to pass a compiled binary from build to deploy?',
        docTitle: 'GitLab CI/CD YAML Reference',
        docUrl: 'https://docs.gitlab.com/ee/ci/yaml/',
        gfgTitle: 'GitLab CI/CD — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/how-to-write-ci-cd-pipeline-using-gitlab/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'In GitLab CI/CD, what is the proper mechanism for passing compiled build output from a build job to a deploy job?',
            options: ['artifacts', 'cache', 'variables', 'runners'],
            correctAnswer: 'artifacts',
            explanation: 'Artifacts are guaranteed outputs passed between stages; cache is a speed optimization that may be cleared.',
          },
        ],
      }),
      makeTopic('GitLab CI/CD', {
        slug: 'gitlab-runners-and-executors',
        title: 'GitLab Runners, Docker executors & tags',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 60,
        summary: 'Choose between Shell, Docker, and Kubernetes executors and route jobs cleanly with runner tags.',
        outcome: 'Explain why Docker/Kubernetes executors provide reproducible, clean build environments.',
        workedExample: 'test:\n  image: node:22-alpine\n  tags: [docker-linux]\n  script: [npm ci, npm test]',
        practiceExercise: 'Compare Shell executor vs Docker executor isolation and specify when to use `services: [postgres:17-alpine]` for integration tests.',
        expectedResult: 'Clean ephemeral runner design with isolated test DB container.',
        troubleshootingHint: 'Protected CI variables are only exposed on protected branches/tags — check branch protection if secrets appear empty.',
        reviewPrompt: 'Why is the Docker executor generally safer than the Shell executor for multi-project runners?',
        docTitle: 'GitLab Runner Executors',
        docUrl: 'https://docs.gitlab.com/runner/executors/',
        gfgTitle: 'What is GitLab — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/gitlab/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Why are `Protected` CI/CD variables in GitLab safer for production deploy credentials?',
            options: [
              'They are injected only into pipelines running on protected branches or tags',
              'They are printed in plaintext in MR comments',
              'They expire every 10 seconds',
              'They disable Docker caching',
            ],
            correctAnswer: 'They are injected only into pipelines running on protected branches or tags',
            explanation: 'Unprotected feature branches and MRs cannot access protected production secrets.',
          },
        ],
      }),
      makeTopic('GitLab CI/CD', {
        slug: 'gitlab-rules-environments-approvals',
        title: 'Rules, DAG `needs:` & protected environments',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Accelerate pipelines with Directed Acyclic Graph (`needs:`) dependencies and gate prod deploys with `when: manual`.',
        outcome: 'Use `rules:` + `needs:` + `environment:` to cut pipeline wall-clock time while protecting production.',
        workedExample: 'deploy_prod:\n  stage: deploy\n  environment: production\n  when: manual\n  rules: [{ if: "$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH" }]',
        practiceExercise: 'Convert a strictly sequential 4-stage pipeline into a DAG using `needs:` so frontend and backend builds run in parallel.',
        expectedResult: 'Faster end-to-end feedback with manual production gate intact.',
        troubleshootingHint: 'Use `workflow:rules` to prevent duplicate pipelines when both branch and merge-request events fire.',
        reviewPrompt: 'How does `needs:` reduce CI/CD pipeline duration?',
        docTitle: 'GitLab CI/CD Directed Acyclic Graph Pipelines',
        docUrl: 'https://docs.gitlab.com/ee/ci/directed_acyclic_graph/',
        gfgTitle: 'CI/CD Explained — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/what-is-ci-cd/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'What does `needs: [build_api]` allow in `.gitlab-ci.yml`?',
            options: [
              'Starts the job as soon as `build_api` succeeds without waiting for unrelated jobs in the previous stage',
              'Installs apt packages automatically',
              'Skips all tests on main',
              'Deletes previous artifacts',
            ],
            correctAnswer: 'Starts the job as soon as `build_api` succeeds without waiting for unrelated jobs in the previous stage',
            explanation: '`needs:` creates a DAG dependency directly on specific prerequisite jobs.',
          },
        ],
      }),
      makeTopic('GitLab CI/CD', {
        slug: 'gitlab-devsecops-registry',
        title: 'Container registry, SAST & secret detection',
        difficulty: 'ADVANCED',
        estimatedMinutes: 75,
        summary: 'Shift security left by scanning dependencies, containers, and commits before images reach the registry.',
        outcome: 'Integrate dependency audit, container scan, and secret detection stages into CI.',
        workedExample: 'include:\n  - template: Security/Secret-Detection.gitlab-ci.yml',
        practiceExercise: 'Add a `security_scan` stage that fails on critical CVEs and tags images with `$CI_COMMIT_SHORT_SHA`.',
        expectedResult: 'Immutable SHA-tagged container images scanned before deployment.',
        troubleshootingHint: 'Tag production images by commit SHA or immutable digest rather than mutable `:latest`.',
        reviewPrompt: 'Why is deploying `:latest` tags a hazard for incident rollbacks?',
        docTitle: 'GitLab Application Security (DevSecOps)',
        docUrl: 'https://docs.gitlab.com/ee/user/application_security/',
        gfgTitle: 'What is DevSecOps — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/devsecops/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'Your team tags every production build as `myapp:latest`. A deploy breaks production and you trigger a rollback, yet the broken version keeps starting. Why?',
            correctAnswer: 'The `:latest` tag was overwritten by the broken build, so pulling `:latest` fetches the broken image again. Always tag releases with immutable commit SHAs or digests.',
            explanation: 'Mutable tags destroy rollback reproducibility; immutable SHAs/digests pinpoint exact artifacts.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 12. GITHUB ACTIONS (4 topics)
  // =========================================================================
  {
    title: 'GitHub Actions',
    slug: 'github-actions',
    icon: 'git',
    section: 'CI/CD & GitOps',
    description: 'Workflows, matrix builds, reusable workflows, GHCR images, OIDC auth, and supply-chain security.',
    topics: [
      makeTopic('GitHub Actions', {
        slug: 'github-actions-workflows',
        title: 'CI workflows, matrix builds & least-privilege tokens',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Automate pull request checks, container builds, and security scans with minimal `permissions:`.',
        outcome: 'Create a workflow with explicit `permissions: contents: read`, dependency caching, and pinned actions.',
        workedExample: 'permissions:\n  contents: read\njobs:\n  test:\n    runs-on: ubuntu-latest',
        practiceExercise: 'Write `.github/workflows/ci.yml` for a TypeScript monorepo that runs typecheck, unit tests, and production build on PRs.',
        expectedResult: 'Fast PR verification with least-privilege GITHUB_TOKEN.',
        troubleshootingHint: 'Pin third-party actions to full commit SHAs in security-sensitive repositories.',
        reviewPrompt: 'Why is OIDC preferable to long-lived AWS access keys in GitHub Actions?',
        docTitle: 'GitHub Actions Documentation',
        docUrl: 'https://docs.github.com/en/actions',
        gfgTitle: 'GitHub Actions — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/github-actions/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Why should workflows declare top-level `permissions: contents: read`?',
            options: [
              'To enforce least privilege on the ephemeral GITHUB_TOKEN',
              'To unlock extra runner CPU cores',
              'To enable public repository forks to access secrets',
              'To disable caching',
            ],
            correctAnswer: 'To enforce least privilege on the ephemeral GITHUB_TOKEN',
            explanation: 'Explicitly restricting token permissions prevents compromised steps from writing to the repo or packages.',
          },
        ],
      }),
      makeTopic('GitHub Actions', {
        slug: 'github-actions-reusable-workflows',
        title: 'Reusable workflows, caching & concurrency',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 60,
        summary: 'Share CI pipelines across repos with `workflow_call` and cancel stale PR runs using `concurrency:`.',
        outcome: 'Add `concurrency: { group: ..., cancel-in-progress: true }` and npm/Docker layer caching.',
        workedExample: 'concurrency:\n  group: ci-${{ github.ref }}\n  cancel-in-progress: true',
        practiceExercise: 'Extract a repeated test job into `.github/workflows/reusable-test.yml` triggered by `on: workflow_call`.',
        expectedResult: 'DRY workflows and automatic cancellation of superseded PR runs (never canceling `main` deploys!).',
        troubleshootingHint: 'Never set `cancel-in-progress: true` on production deploy jobs — only on PR CI checks.',
        reviewPrompt: 'Why should `cancel-in-progress: true` be avoided on Terraform apply or production deploy workflows?',
        docTitle: 'GitHub Actions Reusing Workflows',
        docUrl: 'https://docs.github.com/en/actions/sharing-automations/reusing-workflows',
        gfgTitle: 'CI/CD Pipeline Using GitHub Actions — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/how-to-create-a-basic-ci-workflow-using-github-actions/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'What happens if you enable `cancel-in-progress: true` on a production Terraform apply workflow?',
            options: [
              'A new push could kill an in-flight `terraform apply`, leaving partial infra and a locked state',
              'Terraform automatically pauses safely until the next push',
              'GitHub ignores concurrency on main',
              'It speeds up state locking',
            ],
            correctAnswer: 'A new push could kill an in-flight `terraform apply`, leaving partial infra and a locked state',
            explanation: 'Use `cancel-in-progress: false` for deploys so runs queue sequentially instead of aborting midway.',
          },
        ],
      }),
      makeTopic('GitHub Actions', {
        slug: 'github-actions-docker-ghcr',
        title: 'Building & publishing Docker images to GHCR',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Use `docker/build-push-action` with BuildKit registry caching and immutable SHA/semver tags.',
        outcome: 'Build and push a tagged container image to `ghcr.io` using `packages: write` on the build job only.',
        workedExample: 'permissions:\n  contents: read\n  packages: write',
        practiceExercise: 'Write a workflow that builds a multi-stage Dockerfile with `cache-from: type=gha` and tags by commit SHA.',
        expectedResult: 'Fast cached image builds published only on `main` or release tags (not untrusted PRs).',
        troubleshootingHint: 'Disable `push: true` on pull requests (`push: ${{ github.event_name != \'pull_request\' }}`).',
        reviewPrompt: 'Why should untrusted pull requests from forks build images without `push: true`?',
        docTitle: 'Publishing Docker Images with GitHub Actions',
        docUrl: 'https://docs.github.com/en/actions/use-cases-and-examples/publishing-packages/publishing-docker-images',
        gfgTitle: 'Docker Hub & Registries — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/what-is-docker-hub/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which job-level permission is needed for `GITHUB_TOKEN` to push a container image to GHCR?',
            options: ['packages: write', 'issues: write', 'discussions: read', 'checks: write'],
            correctAnswer: 'packages: write',
            explanation: 'Grant `packages: write` strictly to the publish job while keeping other jobs read-only.',
          },
        ],
      }),
      makeTopic('GitHub Actions', {
        slug: 'github-actions-oidc-deployments',
        title: 'OIDC cloud auth & environment protection rules',
        difficulty: 'ADVANCED',
        estimatedMinutes: 75,
        summary: 'Replace static cloud access keys with short-lived OIDC JWT tokens scoped to specific repos/branches.',
        outcome: 'Write an AWS IAM trust policy restricting `AssumeRoleWithWebIdentity` to `repo:owner/name:ref:refs/heads/main`.',
        workedExample: 'permissions:\n  id-token: write\n  contents: read',
        practiceExercise: 'Draft an IAM trust condition using `token.actions.githubusercontent.com:sub` and GitHub Environment reviewers for `production`.',
        expectedResult: 'Zero long-lived AWS keys stored in GitHub Secrets.',
        troubleshootingHint: 'Always scope the OIDC `sub` claim to both your exact `owner/repo` AND branch/environment — never use wildcard `*`.',
        reviewPrompt: 'What security risk arises if an AWS OIDC trust policy only checks `aud: sts.amazonaws.com` without checking `sub`?',
        docTitle: 'GitHub Actions Security Hardening with OIDC',
        docUrl: 'https://docs.github.com/en/actions/security-for-github-actions/security-hardening-your-deployments/about-security-hardening-with-openid-connect',
        gfgTitle: 'What is OpenID Connect (OIDC) — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/openid-connect-in-aws/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'An AWS IAM role trusts GitHub OIDC (`token.actions.githubusercontent.com`) with `aud: sts.amazonaws.com` but omits the `sub` condition. What is the security impact?',
            correctAnswer: 'Any GitHub repository belonging to any user on GitHub could assume that AWS IAM role. Always restrict `sub` to your exact `repo:<org>/<repo>:environment:production` or branch.',
            explanation: 'Without a `sub` claim condition, any GitHub Actions workflow globally can request a valid JWT for `sts.amazonaws.com`.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 13. ARGO CD (4 topics)
  // =========================================================================
  {
    title: 'Argo CD',
    slug: 'argo-cd',
    icon: 'kubernetes',
    section: 'CI/CD & GitOps',
    description: 'Declarative GitOps reconciliation, drift healing, App-of-Apps, ApplicationSets, sync waves, and Rollouts.',
    topics: [
      makeTopic('Argo CD', {
        slug: 'argocd-gitops-reconciliation',
        title: 'GitOps reconciliation & drift healing',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Continuously reconcile Kubernetes cluster state against Git manifests using Argo CD.',
        outcome: 'Define an Argo CD Application with automated pruning/self-heal and demonstrate drift correction.',
        workedExample: 'syncPolicy:\n  automated:\n    prune: true\n    selfHeal: true',
        practiceExercise: 'Model an Application manifest pointing to a Kustomize overlay in Git and document how manual `kubectl edit` drift is detected and reverted.',
        expectedResult: 'Cluster state converges automatically back to Git source of truth.',
        troubleshootingHint: 'Watch for HPA replica fields causing continuous OutOfSync; omit `replicas` in Git or add `ignoreDifferences`.',
        reviewPrompt: 'How does pull-based GitOps improve cluster security compared to push-based CI deploys?',
        docTitle: 'Argo CD User Guide',
        docUrl: 'https://argo-cd.readthedocs.io/en/stable/',
        gfgTitle: 'What is GitOps — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/software-engineering/overview-of-gitops/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'HARD',
            prompt: 'What does `selfHeal: true` do in an Argo CD automated sync policy?',
            options: [
              'Automatically reverts manual out-of-band changes made directly in the cluster to match Git',
              'Automatically upgrades Kubernetes node kernels',
              'Auto-merges failing pull requests',
              'Deletes persistent volumes when pods restart',
            ],
            correctAnswer: 'Automatically reverts manual out-of-band changes made directly in the cluster to match Git',
            explanation: 'selfHeal reconciles live cluster drift back to the desired manifests declared in Git.',
          },
        ],
      }),
      makeTopic('Argo CD', {
        slug: 'argocd-app-of-apps-applicationsets',
        title: 'App-of-Apps pattern & ApplicationSets',
        difficulty: 'ADVANCED',
        estimatedMinutes: 75,
        summary: 'Bootstrap multi-service and multi-cluster deployments declaratively using ApplicationSets.',
        outcome: 'Compare Git-directory ApplicationSet generators vs static App-of-Apps manifests.',
        workedExample: 'generators:\n  - git:\n      repoURL: https://github.com/org/gitops\n      directories: [{ path: "apps/*" }]',
        practiceExercise: 'Write an ApplicationSet that automatically deploys every subdirectory under `clusters/prod/*` into its matching namespace.',
        expectedResult: 'Adding a new service directory in Git automatically provisions its Argo CD Application.',
        troubleshootingHint: 'Be careful with `preserveResourcesOnDeletion` on ApplicationSets so deleting a generator filter does not accidentally wipe prod apps.',
        reviewPrompt: 'Why is an ApplicationSet often cleaner than maintaining dozens of copy-pasted Application YAML files?',
        docTitle: 'Argo CD ApplicationSet Controller',
        docUrl: 'https://argo-cd.readthedocs.io/en/stable/user-guide/application-set/',
        gfgTitle: 'Argo CD Overview — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/continuous-deployment-to-kubernetes-with-gitops/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'What problem does an Argo CD `ApplicationSet` solve?',
            options: [
              'Templating and automatically generating multiple Argo CD Applications across environments or clusters from generators (Git, clusters, lists)',
              'Replacing Kubernetes Services',
              'Building container images inside Kubernetes',
              'Managing Linux kernel modules',
            ],
            correctAnswer: 'Templating and automatically generating multiple Argo CD Applications across environments or clusters from generators (Git, clusters, lists)',
            explanation: 'ApplicationSets automate multi-cluster/multi-app management declaratively.',
          },
        ],
      }),
      makeTopic('Argo CD', {
        slug: 'argocd-sync-waves-hooks',
        title: 'Sync waves, hooks & DB migration ordering',
        difficulty: 'ADVANCED',
        estimatedMinutes: 75,
        summary: 'Order resource rollouts with `argocd.argoproj.io/sync-wave` and run DB migrations via `PreSync` Jobs.',
        outcome: 'Configure a PreSync database migration Job that must succeed before the app Deployment updates.',
        workedExample: 'annotations:\n  argocd.argoproj.io/hook: PreSync\n  argocd.argoproj.io/hook-delete-policy: BeforeHookCreation',
        practiceExercise: 'Annotate a Kubernetes migration Job as `PreSync` (wave `-1`) and an app Deployment as wave `0`.',
        expectedResult: 'Migration runs to completion before new app replicas roll out; failed migration blocks bad deploy.',
        troubleshootingHint: 'Set `BeforeHookCreation` delete policy so re-running the hook on the next sync does not fail with Job already exists.',
        reviewPrompt: 'In what order do Argo CD sync phases execute (`PreSync`, `Sync`, `PostSync`)?',
        docTitle: 'Argo CD Sync Phases and Waves',
        docUrl: 'https://argo-cd.readthedocs.io/en/stable/user-guide/sync-waves/',
        gfgTitle: 'Kubernetes Deployment Strategies — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/what-are-the-kubernetes-deployment-stratagies/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'HARD',
            prompt: 'Which Argo CD hook executes a Kubernetes Job (such as a database migration) and waits for it to succeed before applying main manifests?',
            options: ['PreSync', 'PostSync', 'Skip', 'SyncFail'],
            correctAnswer: 'PreSync',
            explanation: 'PreSync hooks run and must reach Healthy/Succeeded before the Sync phase begins.',
          },
        ],
      }),
      makeTopic('Argo CD', {
        slug: 'argocd-rollouts-canary',
        title: 'Progressive delivery with Argo Rollouts',
        difficulty: 'ADVANCED',
        estimatedMinutes: 75,
        summary: 'Automate canary traffic shifting and metric-driven rollbacks with Argo Rollouts AnalysisTemplates.',
        outcome: 'Define a canary rollout stepping 10% -> 50% -> 100% with automatic abort on Prometheus 5xx spike.',
        workedExample: 'steps:\n  - setWeight: 10\n  - pause: { duration: 5m }\n  - analysis: { templates: [{ templateName: error-rate }] }',
        practiceExercise: 'Draft a `Rollout` manifest with weighted canary steps and an `AnalysisTemplate` querying HTTP error rate.',
        expectedResult: 'Automated promotion on green metrics and instant rollback on threshold breach.',
        troubleshootingHint: 'Ensure your Ingress controller or service mesh supports weighted traffic splitting for fine-grained canary percentages.',
        reviewPrompt: 'How does Argo Rollouts improve on a standard Kubernetes Deployment rolling update?',
        docTitle: 'Argo Rollouts Documentation',
        docUrl: 'https://argo-rollouts.readthedocs.io/en/stable/',
        gfgTitle: 'Canary Deployment — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/building-the-progressive-delivery-platform/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'During a 10% canary rollout in Argo Rollouts, Prometheus reports error rate jumped from 0.1% to 4.5%. What happens if an AnalysisTemplate enforces `< 1%` error rate?',
            correctAnswer: 'The AnalysisRun fails, Argo Rollouts immediately aborts the canary, shifts 100% of traffic back to the stable ReplicaSet, and scales down the canary.',
            explanation: 'Automated metric analysis turns progressive delivery into a self-protecting release pipeline.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 14. AWS (6 topics)
  // =========================================================================
  {
    title: 'AWS',
    slug: 'aws',
    icon: 'amazonwebservices',
    section: 'Cloud & Production',
    description: 'IAM least privilege, VPC networking, EC2/ALB/ASG, S3/CloudFront/Route53, RDS, containers/Lambda, and CloudWatch.',
    topics: [
      makeTopic('AWS', {
        slug: 'aws-iam-and-vpc',
        title: 'IAM least privilege & VPC networking',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 105,
        summary: 'Design public/private VPC subnets, security groups, and scoped IAM roles without wildcard admin keys.',
        outcome: 'Sketch a 2-AZ VPC with public ALB, private app/DB subnets, and an IAM policy scoped to one S3 bucket.',
        workedExample: 'Effect: Allow, Action: ["s3:GetObject","s3:PutObject"], Resource: "arn:aws:s3:::studyos-backups/*"',
        practiceExercise: 'Write a least-privilege IAM JSON policy for backups and contrast stateful Security Groups with stateless NACLs.',
        expectedResult: 'Valid IAM policy with zero `*` actions on `*` resources and clear subnet routing table.',
        troubleshootingHint: 'If an EC2 instance in a private subnet cannot reach S3, verify NAT Gateway or S3 Gateway VPC Endpoint routes.',
        reviewPrompt: 'How do AWS Security Groups differ from Network ACLs?',
        docTitle: 'AWS IAM Best Practices',
        docUrl: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html',
        gfgTitle: 'AWS IAM Tutorial — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/cloud-computing/aws-iam/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Which statement accurately describes AWS Security Groups?',
            options: [
              'They are stateful and support allow rules only',
              'They are stateless and require explicit deny rules for return traffic',
              'They apply only at the VPC internet gateway',
              'They replace IAM roles for S3 access',
            ],
            correctAnswer: 'They are stateful and support allow rules only',
            explanation: 'Security Groups track connection state (return traffic is automatically allowed) and evaluate allow rules only.',
          },
        ],
      }),
      makeTopic('AWS', {
        slug: 'aws-ec2-alb-asg',
        title: 'EC2, Application Load Balancers & Auto Scaling',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Serve highly available workloads across multiple Availability Zones using Launch Templates, ALBs, and ASGs.',
        outcome: 'Trace ALB target group health checks and design an Auto Scaling Group across 2+ private subnets.',
        workedExample: 'Client -> HTTPS ALB (public subnets) -> Target Group -> EC2 ASG (private subnets, SG allows only ALB SG)',
        practiceExercise: 'Design an ALB + ASG architecture with target tracking at 60% CPU and zero public IPs on EC2 instances.',
        expectedResult: 'Instances reachable only via ALB; SSH replaced with AWS Systems Manager Session Manager.',
        troubleshootingHint: 'If ALB targets show `Unhealthy`, verify the instance Security Group allows traffic from the ALB Security Group on the healthcheck port and path.',
        reviewPrompt: 'Why should EC2 security groups reference the ALB Security Group ID instead of `0.0.0.0/0`?',
        docTitle: 'Elastic Load Balancing (ALB) Documentation',
        docUrl: 'https://docs.aws.amazon.com/elasticloadbalancing/latest/application/introduction.html',
        gfgTitle: 'What is Amazon EC2 — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/cloud-computing/what-is-elastic-compute-cloud-ec2/',
        questions: [
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'MEDIUM',
            prompt: 'An ALB returns 503 Service Unavailable and all EC2 targets are marked Unhealthy, even though `curl localhost:3000/health` returns 200 on the instance. What should you check first?',
            correctAnswer: 'Check that the EC2 Security Group allows inbound TCP 3000 from the ALB Security Group, the app binds to `0.0.0.0` (not `127.0.0.1`), and the Target Group health check path/matcher matches `/health` (200).',
            explanation: 'Binding only to localhost or blocking the ALB SG is the #1 cause of healthy-locally / unhealthy-at-ALB targets.',
          },
        ],
      }),
      makeTopic('AWS', {
        slug: 'aws-s3-cloudfront-route53',
        title: 'S3, lifecycle policies, CloudFront & Route 53',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Host private static assets behind CloudFront OAC, automate S3 lifecycle tiering, and manage Route 53 Alias records.',
        outcome: 'Configure a locked-down private S3 bucket served exclusively via CloudFront Origin Access Control.',
        workedExample: 'S3 Block Public Access: ON -> CloudFront OAC -> HTTPS custom domain via ACM + Route 53 Alias',
        practiceExercise: 'Write an S3 lifecycle rule transitioning backups to Glacier Instant Retrieval after 30 days and expiring after 365 days.',
        expectedResult: 'Cost-optimized, encrypted bucket with zero public bucket ACLs.',
        troubleshootingHint: 'Remember ACM TLS certificates used by CloudFront must be provisioned in `us-east-1`.',
        reviewPrompt: 'Why is a Route 53 Alias record better than a CNAME at the zone apex (`example.com`)?',
        docTitle: 'Amazon S3 Security Best Practices',
        docUrl: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/security-best-practices.html',
        gfgTitle: 'Amazon S3 — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/cloud-computing/amazon-s3/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which AWS feature lets CloudFront serve files from a completely private S3 bucket with Block Public Access enabled?',
            options: ['Origin Access Control (OAC)', 'Public Read ACL', 'NAT Gateway', 'EC2 Key Pair'],
            correctAnswer: 'Origin Access Control (OAC)',
            explanation: 'OAC signs CloudFront requests to S3 using SigV4 so the bucket stays private.',
          },
        ],
      }),
      makeTopic('AWS', {
        slug: 'aws-rds-and-backups',
        title: 'RDS Multi-AZ, read replicas & backup drills',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Distinguish RDS Multi-AZ high availability from Read Replicas for read scaling and practice point-in-time recovery.',
        outcome: 'Choose correctly between Multi-AZ failover and Read Replicas for availability vs read throughput.',
        workedExample: 'Multi-AZ = synchronous standby failover (HA); Read Replica = asynchronous read scaling',
        practiceExercise: 'Design a private-subnet RDS PostgreSQL deployment with automated backups, encrypted storage, and snapshot restore rehearsal.',
        expectedResult: 'Zero public IP on RDS, SG allowing 5432 only from app SG, and tested PITR plan.',
        troubleshootingHint: 'RDS Multi-AZ standby is NOT readable by applications — add a Read Replica if you need read offloading.',
        reviewPrompt: 'What is the core difference between RDS Multi-AZ and an RDS Read Replica?',
        docTitle: 'Amazon RDS Multi-AZ Deployments',
        docUrl: 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.html',
        gfgTitle: 'Amazon RDS — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/cloud-computing/amazon-rds/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'What is the primary purpose of an Amazon RDS Multi-AZ standby instance?',
            options: [
              'Synchronous replication and automatic failover for high availability',
              'Serving analytics read queries',
              'Replacing automated backups completely',
              'Providing public internet SSH access',
            ],
            correctAnswer: 'Synchronous replication and automatic failover for high availability',
            explanation: 'Multi-AZ is for HA failover; Read Replicas handle asynchronous read scaling.',
          },
        ],
      }),
      makeTopic('AWS', {
        slug: 'aws-ecr-ecs-lambda',
        title: 'ECR, ECS Fargate & serverless Lambda',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Store images in private ECR repositories with scan-on-push and compare ECS Fargate, EKS, and Lambda.',
        outcome: 'Select the right AWS compute model (Lambda vs Fargate vs EKS) for a given workload profile.',
        workedExample: 'Event-driven thumbnailer -> Lambda; 3 web services with small team -> ECS Fargate; multi-team platform -> EKS',
        practiceExercise: 'Write an ECR lifecycle policy keeping only the last 20 tagged images and expiring untagged images after 7 days.',
        expectedResult: 'Controlled ECR storage cost and clear compute decision matrix.',
        troubleshootingHint: 'Watch for ECS task execution role vs task role: execution role pulls ECR images/logs; task role is what your app code uses for AWS APIs.',
        reviewPrompt: 'What is the difference between an ECS Task Execution Role and an ECS Task Role?',
        docTitle: 'Amazon ECS on AWS Fargate',
        docUrl: 'https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Fargate.html',
        gfgTitle: 'AWS Tutorial — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/cloud-computing/aws-tutorial/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'In Amazon ECS, which IAM role grants the ECS agent permission to pull container images from ECR and push logs to CloudWatch?',
            options: ['Task Execution Role', 'Task Role', 'EC2 Key Pair', 'CloudFront OAC'],
            correctAnswer: 'Task Execution Role',
            explanation: 'Task Execution Role is used by ECS infrastructure (ECR pull, secrets fetch, CloudWatch logs); Task Role is assumed by the application container itself.',
          },
        ],
      }),
      makeTopic('AWS', {
        slug: 'aws-cloudwatch-cloudtrail-cost',
        title: 'CloudWatch alarms, CloudTrail auditing & FinOps',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        summary: 'Monitor metrics/logs with CloudWatch, audit API calls with CloudTrail, and set AWS Budgets alerts.',
        outcome: 'Configure a billing alarm, distinguish CloudWatch vs CloudTrail, and spot top idle-resource wastes.',
        workedExample: 'CloudWatch = performance metrics & app logs; CloudTrail = who called which AWS API and when',
        practiceExercise: 'Audit an AWS account checklist: enable CloudTrail multi-region, set log retention (30d instead of Never Expire), and create an AWS Budget alert.',
        expectedResult: 'Full audit trail plus cost guardrails preventing surprise bills.',
        troubleshootingHint: 'Unbounded CloudWatch Log Groups (`Never Expire`) and forgotten NAT Gateways/unattached EBS volumes are common surprise charges.',
        reviewPrompt: 'Which AWS service tells you WHO deleted an S3 bucket or modified a Security Group at 2 AM?',
        docTitle: 'AWS CloudTrail User Guide',
        docUrl: 'https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-user-guide.html',
        gfgTitle: 'Amazon CloudWatch — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/cloud-computing/amazon-cloudwatch/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'EASY',
            prompt: 'Which AWS service records an audit log of IAM user and role API calls (such as deleting an EC2 instance or editing a Security Group)?',
            options: ['AWS CloudTrail', 'Amazon Route 53', 'AWS Shield', 'Amazon EFS'],
            correctAnswer: 'AWS CloudTrail',
            explanation: 'CloudTrail tracks API/governance activity; CloudWatch tracks operational metrics and application logs.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 15. PRODUCTION KUBERNETES / EKS (5 topics)
  // =========================================================================
  {
    title: 'Production Kubernetes / EKS',
    slug: 'production-eks',
    icon: 'kubernetes',
    section: 'Cloud & Production',
    description: 'EKS hardening, PDBs & IRSA, Prometheus/Grafana observability, autoscaling, upgrades, and incident debugging.',
    topics: [
      makeTopic('Production Kubernetes / EKS', {
        slug: 'eks-production-readiness',
        title: 'EKS autoscaling, PDBs & IRSA security',
        difficulty: 'ADVANCED',
        estimatedMinutes: 120,
        summary: 'Operate resilient EKS clusters with PodDisruptionBudgets, HPA/Karpenter, and Pod Identity/IRSA.',
        outcome: 'Audit a workload manifest for production readiness: requests/limits, PDB, topology spread, and non-root securityContext.',
        workedExample: 'apiVersion: policy/v1\nkind: PodDisruptionBudget\nspec:\n  minAvailable: 1',
        practiceExercise: 'Harden a sample Kubernetes Deployment manifest with `runAsNonRoot: true`, `readOnlyRootFilesystem: true`, PDB, and HPA.',
        expectedResult: 'Manifest passes dry-run and tolerates voluntary node drains without downtime.',
        troubleshootingHint: 'Avoid setting `minAvailable: 100%` on a PDB — it will block node drains during cluster upgrades.',
        reviewPrompt: 'Why can a misconfigured PodDisruptionBudget stall an EKS node group upgrade?',
        docTitle: 'Amazon EKS Best Practices Guides',
        docUrl: 'https://aws.github.io/aws-eks-best-practices/',
        gfgTitle: 'Amazon EKS Overview — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/amazon-web-services-introduction-to-amazon-eks/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'HARD',
            prompt: 'What happens during a node drain if a Deployment with 1 replica has a PodDisruptionBudget of minAvailable: 1?',
            options: [
              'The drain blocks because evicting the sole pod would violate the PDB',
              'Kubernetes automatically scales the Deployment to 3 replicas',
              'The PDB is ignored during upgrades',
              'The pod is deleted without graceful termination',
            ],
            correctAnswer: 'The drain blocks because evicting the sole pod would violate the PDB',
            explanation: 'Voluntary evictions honor PDBs; with 1 replica and minAvailable: 1, zero disruptions are allowed.',
          },
        ],
      }),
      makeTopic('Production Kubernetes / EKS', {
        slug: 'k8s-prometheus-grafana',
        title: 'Prometheus, Grafana & Loki observability',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        summary: 'Collect RED/USE metrics with Prometheus, alert via Alertmanager, and visualize dashboards in Grafana.',
        outcome: 'Write a PromQL query for HTTP 5xx error ratio and p95 latency from histogram buckets.',
        workedExample: 'sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))',
        practiceExercise: 'Write a PromQL alerting rule firing when 5xx error ratio exceeds 2% for 5 minutes and pair it with a Grafana panel.',
        expectedResult: 'Clean PromQL query using `rate()` on counters and `histogram_quantile()` on histograms.',
        troubleshootingHint: 'Always wrap Prometheus counters in `rate()` or `increase()` — raw counter values only grow monotonically.',
        reviewPrompt: 'What do the three letters in the RED observability method stand for?',
        docTitle: 'Prometheus Querying Basics (PromQL)',
        docUrl: 'https://prometheus.io/docs/prometheus/latest/querying/basics/',
        gfgTitle: 'Prometheus Monitoring — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/prometheus-monitoring/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'In the RED observability method for request-driven services, what does RED stand for?',
            options: [
              'Rate, Errors, Duration',
              'RAM, Ethernet, Disk',
              'Read, Execute, Delete',
              'Replicas, Endpoints, Daemons',
            ],
            correctAnswer: 'Rate, Errors, Duration',
            explanation: 'RED measures request Rate, Error rate, and request Duration (latency).',
          },
        ],
      }),
      makeTopic('Production Kubernetes / EKS', {
        slug: 'k8s-hpa-vpa-karpenter',
        title: 'Workload & node autoscaling (HPA, VPA, Karpenter)',
        difficulty: 'ADVANCED',
        estimatedMinutes: 90,
        summary: 'Scale Pods horizontally with HPA and provision right-sized nodes dynamically with Karpenter/Cluster Autoscaler.',
        outcome: 'Explain why HPA requires CPU/memory `requests` and how HPA interacts with node autoscaling.',
        workedExample: 'kubectl autoscale deployment web --cpu-percent=70 --min=2 --max=10',
        practiceExercise: 'Configure an HPA with stabilization windows (`scaleDown.stabilizationWindowSeconds: 300`) to avoid scale thrashing.',
        expectedResult: 'Smooth horizontal scaling without rapid up/down flapping.',
        troubleshootingHint: 'If `kubectl get hpa` shows `<unknown>/70%`, verify `metrics-server` is running and Pods declare CPU `requests`.',
        reviewPrompt: 'Why will a CPU-based HPA show `<unknown>` if the Pod spec omits `resources.requests.cpu`?',
        docTitle: 'Kubernetes Horizontal Pod Autoscaling',
        docUrl: 'https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/',
        gfgTitle: 'Horizontal Pod Autoscaler in Kubernetes — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/kubernetes-autoscaling/',
        questions: [
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'HARD',
            prompt: 'Your HPA shows `TARGETS: <unknown>/70%` and refuses to scale under load. What are the two most likely causes?',
            correctAnswer: 'Either `metrics-server` is missing/unhealthy in the cluster, or the target Deployment containers do not define `resources.requests.cpu`.',
            explanation: 'HPA computes utilization percentage as `currentUsage / requestedCPU`, so missing requests or metrics-server yields `<unknown>`.',
          },
        ],
      }),
      makeTopic('Production Kubernetes / EKS', {
        slug: 'k8s-upgrades-and-backups',
        title: 'Cluster upgrades & etcd/Velero disaster recovery',
        difficulty: 'ADVANCED',
        estimatedMinutes: 90,
        summary: 'Plan zero-downtime Kubernetes minor-version upgrades, API deprecation checks, and Velero/etcd backup drills.',
        outcome: 'Create a pre-upgrade checklist covering deprecated APIs (`pluto`), add-on compatibility, PDBs, and rollback backups.',
        workedExample: 'etcdctl snapshot save /backup/etcd.db && etcdctl snapshot status /backup/etcd.db',
        practiceExercise: 'Run an upgrade readiness checklist: verify control plane -> add-ons (VPC CNI, CoreDNS, kube-proxy) -> worker node groups.',
        expectedResult: 'Sequenced zero-downtime upgrade runbook with tested restore plan.',
        troubleshootingHint: 'Never skip minor Kubernetes versions (upgrade 1.30 -> 1.31 -> 1.32 one minor version at a time).',
        reviewPrompt: 'Why must you check deprecated Kubernetes APIs before upgrading an EKS cluster minor version?',
        docTitle: 'Amazon EKS Cluster Upgrades',
        docUrl: 'https://docs.aws.amazon.com/eks/latest/userguide/update-cluster.html',
        gfgTitle: 'Kubernetes Cluster Management — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/kubernetes-cluster/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'How many minor Kubernetes versions can you upgrade in a single EKS control-plane upgrade step?',
            options: ['One minor version at a time (e.g., 1.30 -> 1.31)', 'Up to 5 minor versions at once', 'Any version directly to latest', 'Minor upgrades are not supported'],
            correctAnswer: 'One minor version at a time (e.g., 1.30 -> 1.31)',
            explanation: 'Kubernetes skew policy requires sequential minor-version upgrades.',
          },
        ],
      }),
      makeTopic('Production Kubernetes / EKS', {
        slug: 'k8s-troubleshooting-incidents',
        title: 'Debugging CrashLoopBackOff, OOMKilled & DNS',
        difficulty: 'ADVANCED',
        estimatedMinutes: 105,
        summary: 'Triage the top Kubernetes production failures rapidly using events, previous logs, and ephemeral debug containers.',
        outcome: 'Diagnose ImagePullBackOff, CrashLoopBackOff, OOMKilled, and CoreDNS failures in under 5 minutes.',
        workedExample: 'kubectl describe pod <pod> && kubectl logs <pod> --previous && kubectl debug -it <pod> --image=busybox',
        practiceExercise: 'Build a decision tree mapping Pending, ImagePullBackOff, CrashLoopBackOff, OOMKilled (137), and CreateContainerConfigError to exact fix steps.',
        expectedResult: 'Structured runbook ready for on-call incidents and live interviews.',
        troubleshootingHint: 'Always pass `--previous` to `kubectl logs` when a container is crash-looping so you see the stack trace that caused the crash.',
        reviewPrompt: 'What command lets you attach a temporary troubleshooting shell to a distroless Pod that has no `/bin/sh`?',
        docTitle: 'Kubernetes Debugging Running Pods',
        docUrl: 'https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/',
        gfgTitle: 'Kubernetes Interview Questions & Debugging — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/kubernetes-interview-questions/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'A production Pod built on a `distroless` image has no `sh`, `curl`, or `nslookup`, and is throwing intermittent network errors. How do you debug its network namespace live?',
            correctAnswer: 'Attach an ephemeral debug container using `kubectl debug -it <pod> --image=nicolaka/netshoot --target=<container>` which shares the Pod network namespace without restarting it.',
            explanation: 'Ephemeral containers (`kubectl debug`) inject diagnostic tools into running minimal/distroless Pods safely.',
          },
        ],
      }),
    ],
  },

  // =========================================================================
  // 16. AI AGENTS & CAREER PREP (Optional, 4 topics)
  // =========================================================================
  {
    title: 'AI Agents & Career Prep',
    slug: 'ai-agents-career',
    icon: 'Infinity',
    section: 'Optional & Career',
    description: 'Optional capstone modules: DevOps AI agent guardrails, homelab showcase, résumé, and system design interviews.',
    isOptional: true,
    topics: [
      makeTopic('AI Agents & Career Prep', {
        slug: 'ai-agents-devops-guardrails',
        title: 'AI ops agents, MCP guardrails & human-in-the-loop',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 75,
        isOptional: true,
        summary: 'Use AI assistants safely for incident triage and IaC review with secret redaction and explicit diff approval.',
        outcome: 'Define safe read-only vs approval-gated boundaries for AI tools touching infrastructure.',
        workedExample: 'AI reads redacted logs & proposes Terraform diff -> Human reviews plan -> Approved CI executes apply.',
        practiceExercise: 'Write a 5-rule AI safety checklist covering secret redaction, no autonomous prod mutations, and prompt-injection defenses.',
        expectedResult: 'Clear human-in-the-loop operational policy.',
        troubleshootingHint: 'Treat external logs, web pages, and PR descriptions as untrusted input that may contain prompt injections.',
        reviewPrompt: 'Why should an AI troubleshooting agent never have direct write credentials to production databases?',
        docTitle: 'OWASP Top 10 for LLM Applications',
        docUrl: 'https://owasp.org/www-project-top-10-for-large-language-model-applications/',
        gfgTitle: 'What is an AI Agent — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/artificial-intelligence/agents-artificial-intelligence/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'MEDIUM',
            prompt: 'Before sending a Kubernetes error log to an external LLM API for analysis, what two safeguards must happen?',
            correctAnswer: 'Redact secrets/tokens/PII from the context, and require explicit human review before applying any suggested manifest or command changes.',
            explanation: 'Preventing secret exfiltration and unreviewed mutations is mandatory in DevOps AI workflows.',
          },
        ],
      }),
      makeTopic('AI Agents & Career Prep', {
        slug: 'homelab-architecture-showcase',
        title: 'Homelab architecture & verifiable portfolio projects',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        isOptional: true,
        summary: 'Turn real self-hosted infrastructure (Proxmox, Docker, Cloudflare Tunnel, backups, monitoring) into interview-ready proof.',
        outcome: 'Publish a redacted architecture diagram, incident postmortem, and backup restore drill from your homelab.',
        workedExample: 'Proxmox -> Ubuntu VM -> Docker Compose + UFW + Fail2ban + Cloudflare Tunnel + verified 3 AM DB backups.',
        practiceExercise: 'Document one real problem you solved on your homelab (symptom -> root cause -> exact fix -> verification metric).',
        expectedResult: 'Public-safe README with zero private IPs, tokens, or passwords.',
        troubleshootingHint: 'Interviewers love real troubleshooting stories (DNS bugs, OOMs, disk full, TLS fixes) far more than toy hello-world repos.',
        reviewPrompt: 'What makes a homelab project stand out to a DevOps hiring manager?',
        docTitle: 'The Architecture Decision Record (ADR) Guide',
        docUrl: 'https://adr.github.io/',
        gfgTitle: 'DevOps Projects — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/devops-projects/',
        questions: [
          {
            kind: 'WRITTEN',
            difficulty: 'EASY',
            prompt: 'Outline how you would explain your self-hosted homelab security model in a 90-second interview answer.',
            correctAnswer: 'Cover zero router port forwarding (outbound Cloudflare Tunnel), LAN/Tailscale-only admin services, internal-only DB networks, default-deny UFW + Fail2ban, and automated tested backups.',
            explanation: 'Structured defense-in-depth explanations demonstrate practical production habits.',
          },
        ],
      }),
      makeTopic('AI Agents & Career Prep', {
        slug: 'portfolio-resume-interviews',
        title: 'Homelab portfolio, résumé & incident interviews',
        difficulty: 'INTERMEDIATE',
        estimatedMinutes: 90,
        isOptional: true,
        summary: 'Document verifiable homelab outcomes, tailor a metrics-backed DevOps résumé, and rehearse troubleshooting scenarios.',
        outcome: 'Publish one redacted homelab architecture write-up and complete a 30-minute timed mock interview.',
        workedExample: 'Situation -> Action -> Measurable Result: "Automated PostgreSQL nightly backups with tested restore drill reducing recovery time to 4 minutes."',
        practiceExercise: 'Export one verified practical lab using the redacted portfolio preview and run a timed Troubleshooting mock interview.',
        expectedResult: 'Clean architecture write-up free of private IPs/secrets plus scored interview feedback.',
        troubleshootingHint: 'Never commit raw `.env` files, private SSH keys, or internal hostnames to public portfolio repos.',
        reviewPrompt: 'What three details make a troubleshooting story convincing in a DevOps interview?',
        docTitle: 'Google SRE Book: Effective Troubleshooting',
        docUrl: 'https://sre.google/sre-book/effective-troubleshooting/',
        gfgTitle: 'DevOps Interview Questions — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/devops/devops-interview-questions/',
        questions: [
          {
            kind: 'MCQ',
            difficulty: 'MEDIUM',
            prompt: 'Which step should come FIRST when diagnosing a production latency spike in an interview scenario?',
            options: [
              'Check scope, recent deploys, and telemetry (metrics/logs) to isolate the failing layer',
              'Immediately reboot the database server',
              'Rewrite the application in another language',
              'Delete all caches without checking impact',
            ],
            correctAnswer: 'Check scope, recent deploys, and telemetry (metrics/logs) to isolate the failing layer',
            explanation: 'Structured triage determines blast radius and recent changes before taking disruptive remediation.',
          },
        ],
      }),
      makeTopic('AI Agents & Career Prep', {
        slug: 'system-design-for-devops',
        title: 'High-availability system design & capacity planning',
        difficulty: 'ADVANCED',
        estimatedMinutes: 105,
        isOptional: true,
        summary: 'Design resilient multi-AZ web architectures with CDN caching, load balancers, queues, and failover databases.',
        outcome: 'Whiteboard a fault-tolerant 3-tier system handling 10x traffic spikes without single points of failure.',
        workedExample: 'CDN -> Multi-AZ ALB -> Stateless Auto-Scaling API -> Redis Cache + Multi-AZ Postgres + Async Worker Queue',
        practiceExercise: 'Identify every single point of failure in a single-VM app and propose incremental upgrades within a realistic budget.',
        expectedResult: 'Clear trade-off table covering availability, latency, consistency, and cost.',
        troubleshootingHint: 'Always clarify scale requirements (RPS, read/write ratio, RTO/RPO) before drawing boxes.',
        reviewPrompt: 'What is the difference between RTO (Recovery Time Objective) and RPO (Recovery Point Objective)?',
        docTitle: 'AWS Well-Architected Framework: Reliability Pillar',
        docUrl: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/welcome.html',
        gfgTitle: 'System Design Tutorial — GeeksforGeeks',
        gfgUrl: 'https://www.geeksforgeeks.org/system-design/system-design-tutorial/',
        questions: [
          {
            kind: 'SCENARIO',
            difficulty: 'HARD',
            prompt: 'A stakeholder asks for RPO < 5 minutes and RTO < 15 minutes on a Postgres-backed app. Can nightly `pg_dump` backups alone satisfy this?',
            correctAnswer: 'No — nightly dumps have an RPO of up to 24 hours. Meeting RPO < 5 min and RTO < 15 min requires continuous WAL archiving / streaming replication (or Multi-AZ standby failover) plus tested automated promotion.',
            explanation: 'RPO defines maximum acceptable data loss; RTO defines maximum acceptable recovery downtime.',
          },
        ],
      }),
    ],
  },
];

export interface StarterSyncStats {
  addedSubjects: number;
  addedTopics: number;
  addedResources: number;
  addedQuestions: number;
}

/**
 * Seeds or idempotently upgrades the full editable DevOps starter roadmap for a user.
 * - For brand-new users: creates the full roadmap at 0% progress (zero fabricated completions).
 * - For existing users: adds any missing starter subjects, topics, GeeksforGeeks/official resources,
 *   and topic-linked interview questions WITHOUT modifying existing progress, notes, or completions.
 */
export async function seedStarterDevOpsCurriculum(prisma: PrismaClient, userId: string) {
  const result = await syncStarterDevOpsCurriculum(prisma, userId);
  return result.roadmap;
}

export async function syncStarterDevOpsCurriculum(
  prisma: PrismaClient,
  userId: string
): Promise<{ roadmap: Awaited<ReturnType<PrismaClient['roadmap']['create']>>; stats: StarterSyncStats }> {
  const stats: StarterSyncStats = {
    addedSubjects: 0,
    addedTopics: 0,
    addedResources: 0,
    addedQuestions: 0,
  };

  let roadmap = await prisma.roadmap.findFirst({
    where: { userId, title: 'DevOps roadmap' },
  });

  if (!roadmap) {
    roadmap = await prisma.roadmap.create({
      data: {
        userId,
        title: 'DevOps roadmap',
        description: 'Structured foundations-first DevOps engineering path with labs, checklists, GeeksforGeeks tutorials, and self-checks.',
        isDefault: true,
        sortOrder: 0,
      },
    });
  }

  const existingSubjects = await prisma.subject.findMany({
    where: { roadmapId: roadmap.id, userId },
    include: {
      topics: {
        include: {
          resources: true,
        },
      },
    },
  });

  const existingQuestions = await prisma.question.findMany({
    where: { userId },
    select: { id: true, prompt: true, topicId: true, subjectId: true },
  });
  const existingQuestionByPrompt = new Map(existingQuestions.map((q) => [q.prompt.trim().toLowerCase(), q]));

  for (let sIdx = 0; sIdx < DEVOPS_STARTER_SUBJECTS.length; sIdx++) {
    const s = DEVOPS_STARTER_SUBJECTS[sIdx]!;
    let subject = existingSubjects.find(
      (es) => es.slug === s.slug || es.title.toLowerCase() === s.title.toLowerCase()
    );

    if (!subject) {
      const createdSub = await prisma.subject.create({
        data: {
          roadmapId: roadmap.id,
          userId,
          title: s.title,
          slug: s.slug,
          icon: s.icon,
          section: s.section,
          description: s.description,
          sortOrder: sIdx,
          isOptional: Boolean(s.isOptional),
        },
      });
      subject = { ...createdSub, topics: [] };
      existingSubjects.push(subject);
      stats.addedSubjects += 1;
    } else if (subject.sortOrder !== sIdx) {
      await prisma.subject.update({
        where: { id: subject.id },
        data: { sortOrder: sIdx, description: s.description },
      });
    }

    for (let tIdx = 0; tIdx < s.topics.length; tIdx++) {
      const t = s.topics[tIdx]!;
      let topic = subject.topics.find(
        (et) => et.slug === t.slug || et.title.toLowerCase() === t.title.toLowerCase()
      );

      if (!topic) {
        const createdTopic = await prisma.topic.create({
          data: {
            subjectId: subject.id,
            userId,
            title: t.title,
            slug: t.slug,
            summary: t.summary,
            introMarkdown: t.introMarkdown,
            measurableOutcome: t.measurableOutcome,
            workedExample: t.workedExample,
            practiceExercise: t.practiceExercise,
            expectedResult: t.expectedResult,
            troubleshootingHint: t.troubleshootingHint,
            reviewPrompt: t.reviewPrompt,
            difficulty: t.difficulty,
            estimatedMinutes: t.estimatedMinutes,
            sortOrder: tIdx,
            isOptional: Boolean(t.isOptional),
          },
        });
        await prisma.topicStep.createMany({
          data: t.steps.map((st, idx) => ({
            topicId: createdTopic.id,
            userId,
            title: st.title,
            kind: st.kind,
            estimatedMinutes: st.estimatedMinutes,
            questionCount: st.questionCount ?? null,
            required: st.required ?? true,
            completed: false,
            sortOrder: idx,
          })),
        });
        topic = { ...createdTopic, resources: [] };
        subject.topics.push(topic);
        stats.addedTopics += 1;
      } else if (topic.sortOrder !== tIdx) {
        await prisma.topic.update({
          where: { id: topic.id },
          data: { sortOrder: tIdx },
        });
      }

      // Ensure official doc + GeeksforGeeks resources exist without duplicating
      const existingUrls = new Set(topic.resources.map((r) => (r.url || '').trim().toLowerCase()));
      const existingTitles = new Set(topic.resources.map((r) => r.title.trim().toLowerCase()));
      const missingResources = t.resources.filter(
        (r) =>
          !existingUrls.has(r.url.trim().toLowerCase()) &&
          !existingTitles.has(r.title.trim().toLowerCase())
      );

      if (missingResources.length > 0) {
        await prisma.resource.createMany({
          data: missingResources.map((r) => ({
            userId,
            topicId: topic!.id,
            title: r.title,
            subtitle: r.subtitle,
            url: r.url,
            kind: r.kind,
            iconColor: r.iconColor,
          })),
        });
        stats.addedResources += missingResources.length;
      }

      // Ensure topic-linked interview/self-check questions exist (and link existing ones to topicId if missing)
      for (const q of t.questions) {
        const key = q.prompt.trim().toLowerCase();
        const existingQ = existingQuestionByPrompt.get(key);
        if (!existingQ) {
          const createdQ = await prisma.question.create({
            data: {
              userId,
              subjectId: subject.id,
              topicId: topic.id,
              subjectName: s.title,
              kind: q.kind,
              difficulty: q.difficulty,
              prompt: q.prompt,
              optionsJson: JSON.stringify(q.options),
              correctAnswer: q.correctAnswer,
              explanation: q.explanation,
              rubric: q.rubric ?? null,
            },
          });
          existingQuestionByPrompt.set(key, {
            id: createdQ.id,
            prompt: createdQ.prompt,
            topicId: createdQ.topicId,
            subjectId: createdQ.subjectId,
          });
          stats.addedQuestions += 1;
        } else if (!existingQ.topicId || !existingQ.subjectId) {
          await prisma.question.update({
            where: { id: existingQ.id },
            data: { subjectId: subject.id, topicId: topic.id, subjectName: s.title },
          });
        }
      }
    }
  }

  return { roadmap, stats };
}
