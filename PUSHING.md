# Publishing this repository to GitHub

This repository was created with a placeholder Git identity (`Your Name <you@example.com>`) and
isn't on GitHub yet. These steps put it under your name, so the commits count on your
contribution graph, and publish it.

## 1. Set your identity for this repository

Use the email address that's verified on your GitHub account, or your GitHub no-reply address
(`ID+USERNAME@users.noreply.github.com`, shown under **Settings → Emails**):

```bash
git config user.name "Your Real Name"
git config user.email "you@your-verified-email.com"
```

## 2. Rewrite the existing commits with that identity

This keeps every commit, message and date and only changes the author and committer:

```bash
git rebase --root --exec "git commit --amend --reset-author --no-edit"
```

`--reset-author` also sets each commit's author date to now; that's expected. On Windows run it
from Git Bash or PowerShell with the double quotes exactly as shown.

## 3. Move the release tag to the rewritten history

The rebase creates new commits, so re-create the annotated tag on the new last commit:

```bash
git tag -d v0.1.0
git tag -a v0.1.0 -m "Dogear 0.1.0"
```

## 4. Replace the placeholders

Replace `YOUR-USERNAME` with your GitHub username in `README.md` (badges and clone URLs),
`CHANGELOG.md` (compare links) and `.github/ISSUE_TEMPLATE/config.yml`, then commit:

```bash
# macOS/Linux; on Windows use your editor's find-and-replace
grep -rl "YOUR-USERNAME" README.md CHANGELOG.md .github | xargs sed -i 's/YOUR-USERNAME/your-username/g'
git commit -am "docs: point links at the GitHub repository"
```

If you commit after tagging, move the tag again as in step 3 so it points at the final commit.

## 5. Create the repository and push

Create an **empty** repository called `dogear` on GitHub (no README, licence or .gitignore), then:

```bash
git remote add origin https://github.com/your-username/dogear.git
git push -u origin main --follow-tags
```

Or with the GitHub CLI: `gh repo create dogear --public --source . --push`, then
`git push --tags`.

## Why the email matters

GitHub counts a commit on your contribution graph only when the commit's author email is linked
to your account (a verified address or your no-reply address) and the commit is on the default
branch (or `gh-pages`) of a repository that isn't a fork. Commits made as `you@example.com` would
show up with no profile and count for nobody, which is why step 2 rewrites them.

## After pushing

- The CI workflow runs on the first push (Actions tab). It needs no secrets.
- Dependabot starts opening weekly update pull requests.
- Consider enabling **private vulnerability reporting** (Settings → Code security) as
  [SECURITY.md](SECURITY.md) describes.

## Next time

Connect GitHub to Claude at <https://claude.ai/customize/connectors>; later daily runs then publish
the repository for you automatically under your name.
