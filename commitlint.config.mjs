// Release notes and version bumps are generated from commit messages, so every commit on main
// must follow Conventional Commits: https://www.conventionalcommits.org
// Merge and revert commits made by GitHub are ignored by commitlint's default rules.
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'perf', 'refactor', 'docs', 'test', 'ci', 'build', 'chore', 'revert'],
    ],
  },
};
