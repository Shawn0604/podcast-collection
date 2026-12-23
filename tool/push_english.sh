# 〈英文〉的結果推回 main（english.yml 每一步做完就推，後面的步驟慢或失敗不影響前面）
set -e
git add state/english.json data/english/listen.json
git diff --cached --quiet && exit 0
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -q -m "英文推薦 $(TZ=Australia/Melbourne date '+%F %H:%M')"
for i in 1 2 3; do git pull --rebase -q && git push -q && exit 0; sleep 5; done
echo "::warning::沒有推上去"; exit 1
