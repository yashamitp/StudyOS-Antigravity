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

function makeStandardTopic(
  slug: string,
  title: string,
  subjectName: string,
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED',
  estimatedMinutes: number,
  spec: {
    summary: string;
    outcome: string;
    workedExample: string;
    practiceExercise: string;
    expectedResult: string;
    troubleshootingHint: string;
    reviewPrompt: string;
    docTitle: string;
    docUrl: string;
    question: {
      prompt: string;
      options: string[];
      correctAnswer: string;
      explanation: string;
    };
  },
  isOptional = false
): StarterTopicSpec {
  return {
    title,
    slug,
    summary: spec.summary,
    introMarkdown: `### ${title}\n\n${spec.summary}\n\n**Measurable outcome:** ${spec.outcome}`,
    measurableOutcome: spec.outcome,
    workedExample: spec.workedExample,
    practiceExercise: spec.practiceExercise,
    expectedResult: spec.expectedResult,
    troubleshootingHint: spec.troubleshootingHint,
    reviewPrompt: spec.reviewPrompt,
    difficulty,
    estimatedMinutes,
    isOptional,
    steps: [
      { title: `Review prerequisites for ${title.toLowerCase()}`, kind: 'REVIEW', estimatedMinutes: 15, required: true },
      { title: `Study ${title.toLowerCase()} concepts`, kind: 'LESSON', estimatedMinutes: 20, required: true },
      { title: `${subjectName} lab: ${title}`, kind: 'LAB', estimatedMinutes: 45, required: true },
      { title: 'Write lab notes & verification', kind: 'NOTES', estimatedMinutes: 15, required: true },
      { title: 'Take the self-check', kind: 'SELF_CHECK', estimatedMinutes: 10, questionCount: 5, required: true },
    ],
    resources: [
      {
        title: spec.docTitle,
        subtitle: `${subjectName} official documentation`,
        url: spec.docUrl,
        kind: 'DOC',
        iconColor: 'accent',
      },
    ],
    questions: [
      {
        kind: 'MCQ',
        difficulty: difficulty === 'BEGINNER' ? 'EASY' : difficulty === 'INTERMEDIATE' ? 'MEDIUM' : 'HARD',
        prompt: spec.question.prompt,
        options: spec.question.options,
        correctAnswer: spec.question.correctAnswer,
        explanation: spec.question.explanation,
      },
    ],
  };
}

/**
 * Full original DevOps Starter Roadmap (Section 7.D).
 * Covers foundations -> Linux (complete permissions module) -> Networking -> Shell scripting ->
 * Git & GitHub -> Docker -> Kubernetes -> Terraform -> Ansible -> Jenkins -> GitLab CI/CD ->
 * GitHub Actions -> Argo CD -> AWS -> Production Kubernetes/EKS -> Optional Career & AI Agents.
 * All progress starts at 0% for new users.
 */
export const DEVOPS_STARTER_SUBJECTS: StarterSubjectSpec[] = [
  {
    title: 'DevOps foundations',
    slug: 'devops-foundations',
    icon: 'Infinity',
    section: 'Foundations',
    description: 'Delivery lifecycle, SDLC, environments, observability basics, and incident mindset.',
    topics: [
      makeStandardTopic(
        'sdlc-and-environments',
        'SDLC & deployment environments',
        'DevOps foundations',
        'BEGINNER',
        60,
        {
          summary: 'Understand how code moves from local dev to staging and production with repeatable artifacts.',
          outcome: 'Diagram the promotion flow and list three differences between dev, staging, and production.',
          workedExample: 'Build once -> tag immutable artifact v1.4.2 -> inject environment config via env vars -> promote across staging and prod.',
          practiceExercise: 'Write an environment comparison matrix for a 2-tier web app (dev, staging, prod) covering DB, secrets, TLS, and logging.',
          expectedResult: 'Clear checklist showing immutable build artifacts and isolated secret stores per environment.',
          troubleshootingHint: 'If staging behaves differently from prod, check config drift, OS versions, and hidden hardcoded URLs.',
          reviewPrompt: 'Why should you promote the exact same build artifact rather than rebuilding per environment?',
          docTitle: 'The Twelve-Factor App: Build, release, run',
          docUrl: 'https://12factor.net/build-release-run',
          question: {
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
        }
      ),
      makeStandardTopic(
        'observability-basics',
        'Logs, metrics, and traces',
        'DevOps foundations',
        'BEGINNER',
        75,
        {
          summary: 'Distinguish structured logs, time-series metrics, and distributed traces when diagnosing outages.',
          outcome: 'Map a slow HTTP 502 error to the right telemetry signal first.',
          workedExample: 'Alert fires on 5xx rate metric -> inspect reverse proxy access logs -> trace upstream timeout to slow DB query.',
          practiceExercise: 'Inspect local systemd journal logs (`journalctl -u ssh --since "1 hour ago"`) and extract status counts.',
          expectedResult: 'Filtered log entries with timestamps and severity levels.',
          troubleshootingHint: 'If journalctl shows empty output, verify your user is in the `systemd-journal` group or use a service that is running.',
          reviewPrompt: 'When are metrics better than raw logs for alerting?',
          docTitle: 'OpenTelemetry Observability Primer',
          docUrl: 'https://opentelemetry.io/docs/concepts/observability-primer/',
          question: {
            prompt: 'Which signal is most efficient for alerting on a sudden spike in HTTP 500 error rate?',
            options: ['Time-series metrics', 'Full heap dumps', 'Source control commits', 'Manual SSH checks'],
            correctAnswer: 'Time-series metrics',
            explanation: 'Aggregated counters/rates are lightweight to query continuously and trigger threshold alerts rapidly.',
          },
        }
      ),
    ],
  },
  {
    title: 'Linux',
    slug: 'linux',
    icon: 'linux',
    section: 'Foundations',
    description: 'Filesystem hierarchy, users, groups, file permissions, processes, systemd, and troubleshooting.',
    topics: [
      makeStandardTopic(
        'filesystem-and-navigation',
        'Filesystem hierarchy & navigation',
        'Linux',
        'BEGINNER',
        75,
        {
          summary: 'Navigate the Linux FHS (/etc, /var, /opt, /usr, /proc) and inspect files safely.',
          outcome: 'Locate service configs, log directories, and active process metadata without guessing.',
          workedExample: 'ls -la /etc/nginx && ls -lh /var/log/syslog',
          practiceExercise: 'Explore /etc, /var/log, and /proc/meminfo on an isolated Ubuntu VM and record what each directory stores.',
          expectedResult: 'Accurate map of configuration, variable logs, and kernel virtual files.',
          troubleshootingHint: 'Use `pwd` and `realpath` if symlinks confuse your current directory.',
          reviewPrompt: 'Where do persistent system configuration files and rotating logs typically live?',
          docTitle: 'Filesystem Hierarchy Standard',
          docUrl: 'https://refspecs.linuxfoundation.org/FHS_3.0/fhs/index.html',
          question: {
            prompt: 'Which directory typically holds rotating system and application log files on Ubuntu?',
            options: ['/bin', '/var/log', '/boot', '/dev'],
            correctAnswer: '/var/log',
            explanation: '/var holds variable data files such as logs (/var/log), spools, and caches.',
          },
        }
      ),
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
            difficulty: 'MEDIUM',
            prompt: 'Which command sets owner to alice and group to devops on app.conf?',
            options: ['chmod alice:devops app.conf', 'chown alice:devops app.conf', 'usermod alice:devops app.conf', 'chgrp alice:devops app.conf'],
            correctAnswer: 'chown alice:devops app.conf',
            explanation: 'chown user:group changes both file owner and group ownership.',
          },
          {
            kind: 'TROUBLESHOOTING',
            difficulty: 'MEDIUM',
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
      makeStandardTopic(
        'systemd-and-processes',
        'Processes & systemd services',
        'Linux',
        'INTERMEDIATE',
        90,
        {
          summary: 'Inspect processes with ps/ss and manage unit files, restarts, and logs with systemd.',
          outcome: 'Create a safe systemd user service and inspect its status and journal output.',
          workedExample: 'systemctl status nginx --no-pager && journalctl -u nginx -n 30',
          practiceExercise: 'Write a simple systemd timer/service in a local VM that appends a timestamp to a log file, enable it, and verify with systemctl status.',
          expectedResult: 'Service reports active (running) or static timer active with expected log entries.',
          troubleshootingHint: 'After editing a unit file, always run `systemctl daemon-reload` before restarting.',
          reviewPrompt: 'What is the difference between `systemctl enable` and `systemctl start`?',
          docTitle: 'systemd.service man page',
          docUrl: 'https://www.freedesktop.org/software/systemd/man/systemd.service.html',
          question: {
            prompt: 'Which command reloads systemd unit definitions from disk after editing a .service file?',
            options: ['systemctl daemon-reload', 'systemctl refresh', 'systemctl reboot', 'service reload-all'],
            correctAnswer: 'systemctl daemon-reload',
            explanation: 'daemon-reload tells systemd to re-read modified unit files before starting/restarting services.',
          },
        }
      ),
    ],
  },
  {
    title: 'Networking',
    slug: 'networking',
    icon: 'Network',
    section: 'Foundations',
    description: 'TCP/IP, CIDR subnetting, DNS, HTTP/TLS, firewalls, and packet troubleshooting.',
    topics: [
      makeStandardTopic(
        'cidr-and-subnet-masks',
        'IP addressing & CIDR subnet masks',
        'Networking',
        'BEGINNER',
        90,
        {
          summary: 'Calculate network, broadcast, and usable host ranges for IPv4 CIDR blocks.',
          outcome: 'Partition a /24 network into /26 subnets accurately without a calculator.',
          workedExample: '192.168.10.0/26 -> mask 255.255.255.192 -> 64 addresses (62 usable hosts: .1 to .62).',
          practiceExercise: 'Inspect local interfaces with `ip addr` and `ip route` on your VM and calculate the subnet range of your primary interface.',
          expectedResult: 'Correctly identified interface CIDR, gateway IP, and usable host count.',
          troubleshootingHint: 'Remember usable hosts = 2^(32 - prefix) - 2 (excluding network and broadcast addresses).',
          reviewPrompt: 'How many usable IPv4 host addresses exist in a /27 subnet?',
          docTitle: 'RFC 4632: Classless Inter-domain Routing (CIDR)',
          docUrl: 'https://datatracker.ietf.org/doc/html/rfc4632',
          question: {
            prompt: 'How many usable host IPv4 addresses are in a /26 subnet?',
            options: ['30', '62', '64', '126'],
            correctAnswer: '62',
            explanation: '32 - 26 = 6 host bits -> 2^6 = 64 addresses minus network and broadcast = 62 usable hosts.',
          },
        }
      ),
      makeStandardTopic(
        'dns-and-http-troubleshooting',
        'DNS lookups & HTTP/TLS debugging',
        'Networking',
        'INTERMEDIATE',
        90,
        {
          summary: 'Trace DNS A/AAAA/CNAME/TXT resolution with dig and inspect TLS handshakes with curl.',
          outcome: 'Diagnose whether a connection failure is DNS, TCP port reachability, TLS cert, or HTTP app layer.',
          workedExample: 'dig +short example.com A && curl -Iv https://example.com',
          practiceExercise: 'Run `dig` against a public domain, inspect TTL and authoritative answers, and test local listening sockets with `ss -tulpn`.',
          expectedResult: 'Clear breakdown of DNS resolution path and open listening TCP ports.',
          troubleshootingHint: 'If curl hangs before TLS, check firewall rules and `ss -tln` on the target port.',
          reviewPrompt: 'What is the difference between a DNS A record and a CNAME record?',
          docTitle: 'MDN: An overview of HTTP',
          docUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview',
          question: {
            prompt: 'Which tool shows active listening TCP/UDP sockets on modern Linux systems?',
            options: ['ss -tulpn', 'df -h', 'lsblk', 'chmod -R'],
            correctAnswer: 'ss -tulpn',
            explanation: '`ss` (socket statistics) replaces netstat for inspecting listening TCP/UDP ports and owning processes.',
          },
        }
      ),
    ],
  },
  {
    title: 'Shell scripting',
    slug: 'shell-scripting',
    icon: 'bash',
    section: 'Foundations',
    description: 'Strict-mode Bash scripts, pipes, redirection, exit codes, and safe automation.',
    topics: [
      makeStandardTopic(
        'bash-strict-mode-and-redirection',
        'Pipes, redirection & strict-mode Bash',
        'Shell scripting',
        'BEGINNER',
        90,
        {
          summary: 'Write predictable Bash scripts using `set -euo pipefail`, quoting, and stdout/stderr redirection.',
          outcome: 'Build a reusable backup check script that fails fast on errors and logs stderr cleanly.',
          workedExample: '#!/usr/bin/env bash\nset -euo pipefail\ndf -h / | awk \'NR==2 {print $5}\'',
          practiceExercise: 'Write a script in a temp folder that checks disk usage, redirects stderr to an error log (`2>err.log`), and validates with `shellcheck`.',
          expectedResult: 'Zero shellcheck warnings and non-zero exit code when a simulated command fails.',
          troubleshootingHint: 'Always double-quote `"$var"` to prevent word splitting on filenames with spaces.',
          reviewPrompt: 'What does `2>&1` do in a shell command pipeline?',
          docTitle: 'GNU Bash Reference Manual',
          docUrl: 'https://www.gnu.org/software/bash/manual/bash.html',
          question: {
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
        }
      ),
    ],
  },
  {
    title: 'Git & GitHub',
    slug: 'git-github',
    icon: 'git',
    section: 'Foundations',
    description: 'Branching, rebasing, merge conflicts, pull requests, and signed commits.',
    topics: [
      makeStandardTopic(
        'git-branches-and-prs',
        'Branches, rebasing & pull requests',
        'Git & GitHub',
        'BEGINNER',
        75,
        {
          summary: 'Isolate changes on feature branches, resolve merge conflicts cleanly, and review pull requests.',
          outcome: 'Create a branch, simulate a conflict, resolve it, and inspect linear history with `git log --graph`.',
          workedExample: 'git switch -c feat/healthcheck && git add . && git commit -m "Add /health endpoint"',
          practiceExercise: 'In a local scratch repo, edit the same line on two branches, merge them, resolve the conflict markers, and verify tests pass.',
          expectedResult: 'Clean commit history with conflict resolved and working tree clean.',
          troubleshootingHint: 'Use `git status` and `git diff --check` to ensure no stray `<<<<<<<` conflict markers remain.',
          reviewPrompt: 'When should you avoid `git rebase` on a branch?',
          docTitle: 'Pro Git Book: Branching',
          docUrl: 'https://git-scm.com/book/en/v2/Git-Branching-Branches-in-a-Nutshell',
          question: {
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
        }
      ),
    ],
  },
  {
    title: 'Docker',
    slug: 'docker',
    icon: 'docker',
    section: 'Containers & Orchestration',
    description: 'Multi-stage Dockerfiles, image layers, Compose networks, volumes, and non-root containers.',
    topics: [
      makeStandardTopic(
        'dockerfiles-and-compose',
        'Multi-stage Dockerfiles & Compose',
        'Docker',
        'INTERMEDIATE',
        90,
        {
          summary: 'Build minimal non-root container images and orchestrate app + Postgres locally with Docker Compose.',
          outcome: 'Package a Node/Python web service with a healthcheck, non-root USER, and persistent Postgres volume.',
          workedExample: 'FROM node:22-alpine AS build ... FROM node:22-alpine\nUSER node\nHEALTHCHECK CMD wget -qO- http://127.0.0.1:3000/health || exit 1',
          practiceExercise: 'Write a 2-stage Dockerfile and compose.yml with internal network and named volume; verify data persists after `docker compose down && docker compose up -d`.',
          expectedResult: 'Slim final image running as non-root with surviving database data across container recreations.',
          troubleshootingHint: 'Put `COPY package*.json` and `npm ci` before `COPY . .` to maximize Docker layer cache hits.',
          reviewPrompt: 'Why does a multi-stage Dockerfile reduce both image size and attack surface?',
          docTitle: 'Docker Multi-stage Builds',
          docUrl: 'https://docs.docker.com/build/building/multi-stage/',
          question: {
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
        }
      ),
    ],
  },
  {
    title: 'Kubernetes',
    slug: 'kubernetes',
    icon: 'kubernetes',
    section: 'Containers & Orchestration',
    description: 'Pods, Deployments, Services, Ingress, ConfigMaps, Secrets, probes, and debugging.',
    topics: [
      makeStandardTopic(
        'k8s-deployments-services',
        'Deployments, Services & health probes',
        'Kubernetes',
        'INTERMEDIATE',
        105,
        {
          summary: 'Deploy stateless workloads with readiness/liveness probes and expose them via ClusterIP Services.',
          outcome: 'Roll out a Deployment on a local cluster (kind/k3s), perform a zero-downtime update, and roll back.',
          workedExample: 'kubectl apply -f deployment.yaml && kubectl rollout status deploy/web && kubectl rollout undo deploy/web',
          practiceExercise: 'Create a 2-replica Deployment with readinessProbe and resource requests/limits on kind or k3s, then break the probe and diagnose via `kubectl describe pod`.',
          expectedResult: 'Traffic stops routing to unready pods without killing healthy replicas.',
          troubleshootingHint: 'Always inspect `kubectl describe pod <name>` and `kubectl logs <name> --previous` for CrashLoopBackOff.',
          reviewPrompt: 'How do readiness probes differ from liveness probes in Kubernetes?',
          docTitle: 'Kubernetes Configure Liveness, Readiness and Startup Probes',
          docUrl: 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/',
          question: {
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
        }
      ),
    ],
  },
  {
    title: 'Terraform',
    slug: 'terraform',
    icon: 'terraform',
    section: 'Infrastructure as Code',
    description: 'HCL modules, remote state & locking, plan/apply workflows, and drift detection.',
    topics: [
      makeStandardTopic(
        'terraform-state-and-modules',
        'State management, plans & reusable modules',
        'Terraform',
        'INTERMEDIATE',
        90,
        {
          summary: 'Author declarative infrastructure using variables, outputs, modules, and locked remote state.',
          outcome: 'Run `terraform init`, `plan`, `apply`, and `destroy` safely using local or Docker provider resources.',
          workedExample: 'terraform fmt -check && terraform validate && terraform plan -out=tfplan',
          practiceExercise: 'Create a small Terraform module with input validation that provisions a local file or Docker container, inspect `terraform.tfstate`, and clean up with `terraform destroy`.',
          expectedResult: 'Clean plan showing exact additions/destructions with zero unexpected drift.',
          troubleshootingHint: 'Never commit `terraform.tfstate` or `.tfvars` containing secrets to Git.',
          reviewPrompt: 'Why is state locking essential when a team shares Terraform remote state?',
          docTitle: 'Terraform Language Documentation',
          docUrl: 'https://developer.hashicorp.com/terraform/language',
          question: {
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
        }
      ),
    ],
  },
  {
    title: 'Ansible',
    slug: 'ansible',
    icon: 'bash',
    section: 'Infrastructure as Code',
    description: 'Idempotent playbooks, inventories, roles, handlers, and Ansible Vault.',
    topics: [
      makeStandardTopic(
        'ansible-idempotent-playbooks',
        'Idempotent playbooks, roles & handlers',
        'Ansible',
        'INTERMEDIATE',
        90,
        {
          summary: 'Automate server hardening and Nginx configuration idempotently across Ubuntu hosts.',
          outcome: 'Run an Ansible playbook twice against a local VM and achieve `changed=0` on the second run.',
          workedExample: 'ansible-playbook -i inventory.ini site.yml --check --diff',
          practiceExercise: 'Write a playbook that installs Nginx, deploys a template config, and triggers a `Restart nginx` handler only when the config changes.',
          expectedResult: 'First run reports `changed`, second run reports `ok` with `changed=0`.',
          troubleshootingHint: 'Prefer native modules (`apt`, `template`, `lineinfile`) over `shell`/`command` to preserve idempotency.',
          reviewPrompt: 'When does an Ansible handler execute?',
          docTitle: 'Ansible Playbooks Documentation',
          docUrl: 'https://docs.ansible.com/ansible/latest/playbook_guide/playbooks_intro.html',
          question: {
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
        }
      ),
    ],
  },
  {
    title: 'Jenkins',
    slug: 'jenkins',
    icon: 'jenkins',
    section: 'CI/CD & GitOps',
    description: 'Declarative Jenkinsfiles, build agents, credentials binding, and pipeline stages.',
    topics: [
      makeStandardTopic(
        'jenkins-declarative-pipelines',
        'Declarative Jenkinsfiles & stages',
        'Jenkins',
        'INTERMEDIATE',
        90,
        {
          summary: 'Define lint, test, build, and archive stages in source-controlled Jenkinsfiles.',
          outcome: 'Author a Declarative Pipeline with `agent`, `stages`, `post { always { ... } }`, and masked credentials.',
          workedExample: 'pipeline { agent any stages { stage("Test") { steps { sh "npm test" } } } }',
          practiceExercise: 'Draft a Jenkinsfile for a Node app that runs tests in a Docker agent and publishes JUnit XML reports in a `post` block.',
          expectedResult: 'Valid pipeline syntax with clear stage boundaries and test report archiving.',
          troubleshootingHint: 'Always wrap secrets with `credentials()` so Jenkins masks them from console output.',
          reviewPrompt: 'What is the advantage of storing a Jenkinsfile in the application repository?',
          docTitle: 'Jenkins Pipeline Syntax',
          docUrl: 'https://www.jenkins.io/doc/book/pipeline/syntax/',
          question: {
            prompt: 'Which Jenkinsfile block runs cleanup or notifications regardless of stage outcome?',
            options: ['post { always { ... } }', 'options { retry }', 'triggers { cron }', 'environment { ... }'],
            correctAnswer: 'post { always { ... } }',
            explanation: 'The `post { always }` section executes after pipeline stages finish, whether they pass or fail.',
          },
        }
      ),
    ],
  },
  {
    title: 'GitLab CI/CD',
    slug: 'gitlab-cicd',
    icon: 'git',
    section: 'CI/CD & GitOps',
    description: '`.gitlab-ci.yml` pipelines, runners, caching, artifacts, and protected environments.',
    topics: [
      makeStandardTopic(
        'gitlab-ci-pipelines',
        'GitLab CI stages, caching & artifacts',
        'GitLab CI/CD',
        'INTERMEDIATE',
        75,
        {
          summary: 'Design fast GitLab pipelines using dependency caching, job artifacts, and branch rules.',
          outcome: 'Distinguish when to use `cache` vs `artifacts` and configure manual production approval.',
          workedExample: 'build:\n  stage: build\n  artifacts:\n    paths: [dist/]\n    expire_in: 1 week',
          practiceExercise: 'Write a `.gitlab-ci.yml` with test, build, and manual deploy stages using `rules:` to restrict deploy to `main`.',
          expectedResult: 'Pipeline config passes GitLab CI lint with clean artifact handoff.',
          troubleshootingHint: 'Use `artifacts` to pass build outputs between stages; `cache` is best-effort for package caches.',
          reviewPrompt: 'Why shouldn’t you rely on GitLab `cache` to pass a compiled binary from build to deploy?',
          docTitle: 'GitLab CI/CD YAML Reference',
          docUrl: 'https://docs.gitlab.com/ee/ci/yaml/',
          question: {
            prompt: 'In GitLab CI/CD, what is the proper mechanism for passing compiled build output from a build job to a deploy job?',
            options: ['artifacts', 'cache', 'variables', 'runners'],
            correctAnswer: 'artifacts',
            explanation: 'Artifacts are guaranteed outputs passed between stages; cache is a speed optimization that may be cleared.',
          },
        }
      ),
    ],
  },
  {
    title: 'GitHub Actions',
    slug: 'github-actions',
    icon: 'git',
    section: 'CI/CD & GitOps',
    description: 'Workflow triggers, matrix tests, OIDC cloud auth, and pinned action SHAs.',
    topics: [
      makeStandardTopic(
        'github-actions-workflows',
        'CI workflows, matrix builds & least-privilege tokens',
        'GitHub Actions',
        'INTERMEDIATE',
        75,
        {
          summary: 'Automate pull request checks, container builds, and security scans with minimal `permissions:`.',
          outcome: 'Create a workflow with explicit `permissions: contents: read`, dependency caching, and pinned actions.',
          workedExample: 'permissions:\n  contents: read\njobs:\n  test:\n    runs-on: ubuntu-latest',
          practiceExercise: 'Write `.github/workflows/ci.yml` for a TypeScript monorepo that runs typecheck, unit tests, and production build on PRs.',
          expectedResult: 'Fast PR verification with least-privilege GITHUB_TOKEN.',
          troubleshootingHint: 'Pin third-party actions to full commit SHAs in security-sensitive repositories.',
          reviewPrompt: 'Why is OIDC preferable to long-lived AWS access keys in GitHub Actions?',
          docTitle: 'GitHub Actions Documentation',
          docUrl: 'https://docs.github.com/en/actions',
          question: {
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
        }
      ),
    ],
  },
  {
    title: 'Argo CD',
    slug: 'argo-cd',
    icon: 'kubernetes',
    section: 'CI/CD & GitOps',
    description: 'Declarative GitOps reconciliation, drift detection, Application manifests, and sync waves.',
    topics: [
      makeStandardTopic(
        'argocd-gitops-reconciliation',
        'GitOps reconciliation & drift healing',
        'Argo CD',
        'ADVANCED',
        90,
        {
          summary: 'Continuously reconcile Kubernetes cluster state against Git manifests using Argo CD.',
          outcome: 'Define an Argo CD Application with automated pruning/self-heal and demonstrate drift correction.',
          workedExample: 'syncPolicy:\n  automated:\n    prune: true\n    selfHeal: true',
          practiceExercise: 'Model an Application manifest pointing to a Kustomize overlay in Git and document how manual `kubectl edit` drift is detected and reverted.',
          expectedResult: 'Cluster state converges automatically back to Git source of truth.',
          troubleshootingHint: 'Watch for mutating admission webhooks or HPA replica fields; configure `ignoreDifferences` when needed.',
          reviewPrompt: 'How does pull-based GitOps improve cluster security compared to push-based CI deploys?',
          docTitle: 'Argo CD User Guide',
          docUrl: 'https://argo-cd.readthedocs.io/en/stable/',
          question: {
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
        }
      ),
    ],
  },
  {
    title: 'AWS',
    slug: 'aws',
    icon: 'amazonwebservices',
    section: 'Cloud & Production',
    description: 'IAM least privilege, VPC subnets & routing, EC2, S3, RDS, CloudWatch, and cost guards.',
    topics: [
      makeStandardTopic(
        'aws-iam-and-vpc',
        'IAM least privilege & VPC networking',
        'AWS',
        'INTERMEDIATE',
        105,
        {
          summary: 'Design public/private VPC subnets, security groups, and scoped IAM roles without wildcard admin keys.',
          outcome: 'Sketch a 2-AZ VPC with public ALB, private app/DB subnets, and an IAM policy scoped to one S3 bucket.',
          workedExample: 'Effect: Allow, Action: ["s3:GetObject","s3:PutObject"], Resource: "arn:aws:s3:::studyos-backups/*"',
          practiceExercise: 'Write a least-privilege IAM JSON policy for backups and contrast stateful Security Groups with stateless NACLs.',
          expectedResult: 'Valid IAM policy with zero `*` actions on `*` resources and clear subnet routing table.',
          troubleshootingHint: 'If an EC2 instance in a private subnet cannot reach S3, verify NAT Gateway or S3 Gateway VPC Endpoint routes.',
          reviewPrompt: 'How do AWS Security Groups differ from Network ACLs?',
          docTitle: 'AWS IAM Best Practices',
          docUrl: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html',
          question: {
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
        }
      ),
    ],
  },
  {
    title: 'Production Kubernetes / EKS',
    slug: 'production-eks',
    icon: 'kubernetes',
    section: 'Cloud & Production',
    description: 'Cluster upgrades, PodDisruptionBudgets, autoscaling, IRSA, network policies, and backups.',
    topics: [
      makeStandardTopic(
        'eks-production-readiness',
        'EKS autoscaling, PDBs & IRSA security',
        'Production Kubernetes / EKS',
        'ADVANCED',
        120,
        {
          summary: 'Operate resilient EKS clusters with PodDisruptionBudgets, HPA/Karpenter, and Pod Identity/IRSA.',
          outcome: 'Audit a workload manifest for production readiness: requests/limits, PDB, topology spread, and non-root securityContext.',
          workedExample: 'apiVersion: policy/v1\nkind: PodDisruptionBudget\nspec:\n  minAvailable: 1',
          practiceExercise: 'Harden a sample Kubernetes Deployment manifest with `runAsNonRoot: true`, `readOnlyRootFilesystem: true`, PDB, and HPA.',
          expectedResult: 'Manifest passes `kubeconform` / dry-run and tolerates voluntary node drains without downtime.',
          troubleshootingHint: 'Avoid setting `minAvailable: 100%` on a PDB — it will block node drains during cluster upgrades.',
          reviewPrompt: 'Why can a misconfigured PodDisruptionBudget stall an EKS node group upgrade?',
          docTitle: 'Amazon EKS Best Practices Guides',
          docUrl: 'https://aws.github.io/aws-eks-best-practices/',
          question: {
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
        }
      ),
    ],
  },
  {
    title: 'AI Agents & Career Prep',
    slug: 'ai-agents-career',
    icon: 'Infinity',
    section: 'Optional & Career',
    description: 'Optional capstone modules: DevOps AI agent guardrails, homelab portfolio, résumé, and interviews.',
    isOptional: true,
    topics: [
      makeStandardTopic(
        'portfolio-resume-interviews',
        'Homelab portfolio, résumé & incident interviews',
        'AI Agents & Career Prep',
        'INTERMEDIATE',
        90,
        {
          summary: 'Document verifiable homelab outcomes, tailor a metrics-backed DevOps résumé, and rehearse troubleshooting scenarios.',
          outcome: 'Publish one redacted homelab architecture write-up and complete a 30-minute timed mock interview.',
          workedExample: 'Situation -> Action -> Measurable Result: "Automated PostgreSQL nightly backups with tested restore drill reducing recovery time to 4 minutes."',
          practiceExercise: 'Export one verified practical lab using the redacted portfolio preview and run a timed Troubleshooting mock interview.',
          expectedResult: 'Clean architecture write-up free of private IPs/secrets plus scored interview feedback.',
          troubleshootingHint: 'Never commit raw `.env` files, private SSH keys, or internal hostnames to public portfolio repos.',
          reviewPrompt: 'What three details make a troubleshooting story convincing in a DevOps interview?',
          docTitle: 'Google SRE Book: Effective Troubleshooting',
          docUrl: 'https://sre.google/sre-book/effective-troubleshooting/',
          question: {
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
        },
        true
      ),
    ],
  },
];

/**
 * Seeds the full editable DevOps starter roadmap for a real user.
 * GUARANTEES all progress starts at 0% (zero fabricated completions, time, or streaks).
 */
export async function seedStarterDevOpsCurriculum(prisma: PrismaClient, userId: string) {
  const existing = await prisma.roadmap.findFirst({
    where: { userId, title: 'DevOps roadmap' },
  });
  if (existing) return existing;

  const roadmap = await prisma.roadmap.create({
    data: {
      userId,
      title: 'DevOps roadmap',
      description: 'Structured foundations-first DevOps engineering path with labs, checklists, and self-checks.',
      isDefault: true,
      sortOrder: 0,
    },
  });

  for (let sIdx = 0; sIdx < DEVOPS_STARTER_SUBJECTS.length; sIdx++) {
    const s = DEVOPS_STARTER_SUBJECTS[sIdx]!;
    const subject = await prisma.subject.create({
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

    for (let tIdx = 0; tIdx < s.topics.length; tIdx++) {
      const t = s.topics[tIdx]!;
      const topic = await prisma.topic.create({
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
          topicId: topic.id,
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

      if (t.resources.length > 0) {
        await prisma.resource.createMany({
          data: t.resources.map((r) => ({
            userId,
            topicId: topic.id,
            title: r.title,
            subtitle: r.subtitle,
            url: r.url,
            kind: r.kind,
            iconColor: r.iconColor,
          })),
        });
      }

      if (t.questions.length > 0) {
        await prisma.question.createMany({
          data: t.questions.map((q) => ({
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
          })),
        });
      }
    }
  }

  return roadmap;
}
