<script setup lang="ts">
import { BadgeState } from '@components/BadgeState';
import HarvesterBackupProgressBar from '../formatters/HarvesterBackupProgressBar.vue';

defineProps({
  restore: {
    type:     Object,
    required: true,
  }
});

const colors = {
  restoring: 'bg-info',
  failed:    'bg-error',
  completed: 'bg-success',
};
</script>

<template>
  <div class="restore-status">
    <BadgeState
      :label="t(`harvester.restore.phase.${ restore.restorePhase }`)"
      :color="colors[restore.restorePhase]"
    />
    <HarvesterBackupProgressBar
      v-if="restore.restorePhase === 'restoring'"
      class="transfer"
      :value="restore.restoreProgress"
    />
    <span
      v-if="restore.failureCondition?.message"
      class="text-error"
    >
      {{ restore.failureCondition.message }}
    </span>
  </div>
</template>

<style lang="scss" scoped>
.restore-status {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;

  .transfer {
    min-width: 150px;
    grid-template-columns: 1fr 48px;
    font-variant-numeric: tabular-nums;
  }

  .text-error {
    overflow-wrap: anywhere;
    white-space: normal;
  }
}
</style>
