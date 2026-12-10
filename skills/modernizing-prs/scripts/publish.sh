#!/usr/bin/env bash
#
# Push the rebased branch under its recorded lease, then confirm the remote
# branch is the local branch tip. Run from inside the repository. Takes its
# arguments from prepare-rebase.sh's output.
#
#   usage: publish.sh <branch> <push-remote> <push-branch> <lease>
#
#   <branch>       BRANCH, the local branch to push
#   <push-remote>  PUSH_REMOTE
#   <push-branch>  PUSH_BRANCH, the branch name on <push-remote>
#   <lease>        LEASE: the remote OID recorded before the fetch, or `none`
#
# With an OID, pushes with --force-with-lease=<push-branch>:<lease>, which
# overwrites the remote only while it still holds that OID. With `none`, pushes
# with -u and no force, which git rejects unless it fast-forwards. Never a bare
# --force.
#
# Requires `git` on PATH. Prints `PUSHED=<oid>` on success; git's own push
# output goes to stderr.
#
# Exit codes, each with a reason on stderr:
#
#   0  pushed, and the remote branch is the local branch tip
#   1  git is missing, <branch> does not exist, or ls-remote failed
#   2  wrong argument count, or <lease> is neither an OID nor `none`
#   3  the push failed and the remote branch moved: it no longer holds
#      <lease>, or with `none` it now exists, so the lease or the
#      fast-forward check rejected the push. git's stderr is passed through.
#      Nothing changed on the remote; do not retry
#   4  the push reported success but the remote branch is not the local tip
#   5  the push failed and the remote branch still holds <lease>, or is still
#      absent with `none`: a hook, authentication, network, or other push
#      error, not a moved remote. The tail of git's stderr follows the reason.
#      Nothing changed on the remote

set -euo pipefail

# The skill file that explains each exit code, relative to the skill directory.
doc_file=SKILL.md

# Prints `see <absolute path of doc_file>`. It resolves the physical path with
# builtins only, so a symlinked scripts directory or a PATH without dirname
# still names the real file, and a failed resolution never changes the exit.
see_doc() {
  local dir=. real
  if [[ ${BASH_SOURCE[0]} == */* ]]; then dir=${BASH_SOURCE[0]%/*}; fi
  real=$(CDPATH='' cd -P -- "$dir" && pwd -P) || real=$dir
  echo "see ${real%/*}/$doc_file" >&2
}

die() {
  local code=$1
  shift
  echo "publish: $*" >&2
  see_doc
  exit "$code"
}

usage() {
  echo "usage: publish.sh <branch> <push-remote> <push-branch> <lease>" >&2
  see_doc
  exit 2
}

if [[ $# -ne 4 ]]; then
  usage
fi
branch=$1 push_remote=$2 push_branch=$3 lease=$4

# 40 hex digits for SHA-1 repositories, 64 for SHA-256.
if [[ $lease != none && ! $lease =~ ^([0-9a-f]{40}|[0-9a-f]{64})$ ]]; then
  die 2 "lease is neither an OID nor none: $lease"
fi

command -v git >/dev/null 2>&1 || die 1 "missing required tool: git"
local_oid=$(git rev-parse --verify --quiet "refs/heads/$branch^{commit}") ||
  die 1 "no local branch: $branch"

read_remote_oid() {
  remote_oid=$(git ls-remote "$push_remote" "refs/heads/$push_branch") ||
    die 1 "git ls-remote $push_remote failed"
  remote_oid=${remote_oid%%[[:space:]]*}
}

push_log=$(mktemp)
trap 'rm -f "$push_log"' EXIT

if [[ $lease == none ]]; then
  push_args=(-u "$push_remote" "$branch:$push_branch")
  expected_remote_oid=
else
  push_args=(--force-with-lease="$push_branch:$lease" "$push_remote" "$branch:$push_branch")
  expected_remote_oid=$lease
fi

if ! git push "${push_args[@]}" 2>&1 | tee "$push_log" >&2; then
  read_remote_oid
  if [[ $remote_oid == "$expected_remote_oid" ]]; then
    die 5 "push to $push_remote $push_branch failed, but the remote still holds ${expected_remote_oid:-no branch}, so the remote did not move. Stop and report this git output:
$(tail -n 20 "$push_log")"
  fi
  die 3 "push to $push_remote $push_branch failed; the remote moved from ${expected_remote_oid:-no branch} to $remote_oid. Stop and report, do not retry"
fi

read_remote_oid
[[ $remote_oid == "$local_oid" ]] ||
  die 4 "$push_remote $push_branch is ${remote_oid:-absent}, not the local tip $local_oid"

echo "PUSHED=$local_oid"
