#!/bin/sh
# Push only what carries the maintainer's identity.
#
#     ci/push.sh [remote] [branch]
#
# Defaults to origin and the current branch. Before pushing it reads every commit in the range it
# is about to send and refuses when any of them has an author or a committer that is not
# irvan-putra <irvan.putra@gmail.com>. After pushing it reads the branch back from the remote and
# fails when the tip there is not the commit it verified.
#
# Why this exists: a patch applied with git am keeps the author it was written with, so a patch cut
# on another machine can arrive carrying a placeholder author and land without anything noticing.
# This repository had no guard until 28 December 2026 and exactly that happened - one commit was
# pushed authored by "sabet <a@b>" and had to be rewritten and force-pushed minutes later.
set -eu

name="irvan-putra"
email="irvan.putra@gmail.com"

remote=${1:-origin}
branch=${2:-$(git rev-parse --abbrev-ref HEAD)}
if [ "$branch" = "HEAD" ]; then
    echo "ci/push.sh: detached HEAD, name the branch to push" >&2
    exit 1
fi

# The range being pushed: everything on this branch the remote branch does not already have.
if git rev-parse --verify -q "refs/remotes/$remote/$branch" >/dev/null; then
    base=$(git merge-base HEAD "refs/remotes/$remote/$branch" 2>/dev/null || true)
else
    base=""
fi
if [ -n "$base" ]; then
    commits=$(git rev-list "$base..HEAD")
else
    # A branch the remote does not have yet: everything HEAD carries that no remote already does,
    # so a new branch is judged on the commits it actually adds rather than on the whole history.
    commits=$(git rev-list HEAD --not --remotes)
fi

bad=""
for c in $commits; do
    author=$(git log -1 --format='%an <%ae>' "$c")
    committer=$(git log -1 --format='%cn <%ce>' "$c")
    if [ "$author" != "$name <$email>" ] || [ "$committer" != "$name <$email>" ]; then
        bad="$bad$(git log -1 --format='%h %an <%ae> | %cn <%ce>' "$c")
"
    fi
done
if [ -n "$bad" ]; then
    echo "ci/push.sh: these commits do not carry $name <$email> as both author and committer:" >&2
    echo "$bad" >&2
    echo "ci/push.sh: amend them with git commit --amend --reset-author before pushing." >&2
    exit 1
fi

before=$(git rev-parse HEAD)
git push "$remote" "HEAD:$branch"
git fetch -q "$remote" "$branch"
after=$(git rev-parse "refs/remotes/$remote/$branch")
if [ "$after" != "$before" ]; then
    echo "ci/push.sh: $remote/$branch is $after, not the $before that was checked" >&2
    exit 1
fi
echo "ci/push.sh: pushed $branch at $before, author and committer $email"
