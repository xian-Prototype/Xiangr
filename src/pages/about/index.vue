<script setup lang="ts">
const { t } = useI18n()

const email = "ajeb91wgm@mozmail.com"
</script>

<template>
  <div class="about-page">
    <el-card shadow="never">
      <div class="about-content">
        <p class="line">
          {{ t('有更好的翻译？') }}
        </p>
        <p class="line">
          {{ t('有更好的建议？') }}
        </p>
        <p class="line">
          {{ t('请联系我：') }}
          <a class="email" :href="`mailto:${email}`">{{ email }}</a>
        </p>
      </div>
    </el-card>
    <p class="credit">
      MIT License © 2025
      <a href="https://github.com/luyh7/milkonomy" target="_blank" rel="noopener noreferrer">luyh7</a>
      © 2026
      <a href="https://github.com/xian-Prototype/MilkyPrice/" target="_blank" rel="noopener noreferrer">Xiangr</a>
    </p>
  </div>
</template>

<style lang="scss" scoped>
.about-page {
  padding: 16px;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-height: calc(100vh - 140px);
}

.credit {
  // 置于页面最下方，字号克制且不参与多语言
  margin: auto 0 0;
  padding: 10px 0 4px;
  text-align: center;
  font-size: 12px;
  color: var(--el-text-color-placeholder);

  a {
    color: inherit;
    text-decoration: none;

    &:hover {
      color: var(--el-color-primary);
      text-decoration: underline;
    }
  }
}

.about-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  min-height: 320px;
  text-align: center;

  .line {
    margin: 0;
    font-size: 16px;
    line-height: 1.6;
    color: var(--el-text-color-regular);
  }

  .email {
    color: var(--el-color-primary);
    text-decoration: none;
    word-break: break-all;

    &:hover {
      text-decoration: underline;
    }
  }
}

@media (max-width: 576px) {
  .about-page {
    padding: 8px;
  }

  .about-content {
    min-height: 240px;
    font-size: 14px;

    .line {
      font-size: 14px;
    }
  }
}
</style>
