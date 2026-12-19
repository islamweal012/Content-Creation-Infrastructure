#!/bin/sh
set -e
git config core.hooksPath qa/hooks
echo "تم تنصيب البوابة: كل commit هيعدي على lint-rules + الاختبارات"
