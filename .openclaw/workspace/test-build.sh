cd /data
rm -rf .next
npx next build > build-log-2.txt 2>&1
echo $? > build-exit-code.txt
