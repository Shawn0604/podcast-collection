# 〈英文〉的結果推回 main（english.yml 每一步做完就推，後面的步驟慢或失敗不影響前面）
# 兩次同時存檔撞在一起時用這次的，合完要還是正常的 JSON 才推
set -e
git add state/english.json data/english/listen.json data/must_know.json
git diff --cached --quiet && exit 0
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -q -m "英文推薦 $(TZ=Australia/Melbourne date '+%F %H:%M')"
ok() { node -e "for (const f of ['state/english.json','data/english/listen.json','data/must_know.json']) JSON.parse(require('fs').readFileSync(f,'utf8'))"; }
for i in 1 2 3; do
  if git pull --rebase -q -X theirs; then ok || break; git push -q && exit 0
  else git rebase --abort 2>/dev/null || true; fi
  sleep 5
done
echo "::warning::沒有推上去"; exit 1
