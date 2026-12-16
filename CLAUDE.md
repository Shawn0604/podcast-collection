# 給 Claude 的說明

開始工作前，在這個 repo 的根目錄先跑一次：

```
git config core.hooksPath .githooks
```

這樣 `git push` 前會先跑 docs.yml 的離線檢查（[tool/pre_push.js](tool/pre_push.js)），沒過就不推，不會推上去才收到失敗通知信。只推 `issues/` 這類 docs.yml 不看的檔案時直接放行。已經設過的 clone 再跑一次也沒關係。

其他說明看 [README.md](README.md)。
