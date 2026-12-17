<script>
import { Banner } from '@components/Banner';
import ButtonGroup from '@shell/components/ButtonGroup';
import SortableTable from '@shell/components/SortableTable';
import { AGE } from '@shell/config/table-headers';
import RestoreStatus from '../../../../components/RestoreStatus.vue';
import { countedNamespaces } from '../../../../store/harvester-store/getters';
import { HCI } from '../../../../types';

const headers = [
  {
    name:     'target',
    labelKey: 'harvester.tableHeaders.targetVm',
    value:    'target',
    sort:     'target',
    search:   ['target', 'id'],
  },
  {
    name:     'namespace',
    labelKey: 'tableHeaders.namespace',
    value:    'namespace',
    sort:     'namespace',
  },
  {
    name:     'state',
    labelKey: 'tableHeaders.state',
    value:    'restorePhase',
    sort:     ['restorePhase', 'restoreProgress.percentage'],
    search:   ['restorePhase', 'failureCondition.message'],
    width:    290,
  },
  {
    name:     'backup',
    labelKey: 'harvester.backup.restore.backup',
    value:    'sourceBackup',
    sort:     'sourceBackup',
  },
  {
    name:     'mode',
    labelKey: 'harvester.restore.mode',
    value:    'newVM',
    sort:     'newVM',
    search:   false,
  },
  AGE,
];

// Keep resource actions out of the table, including its keyboard and context menus.
function restoreRow(restore) {
  return {
    id:                restore.id,
    target:            restore.spec.target.name,
    namespace:         restore.metadata.namespace,
    newVM:             restore.spec.newVM,
    sourceBackup:      restore.sourceBackup,
    creationTimestamp: restore.creationTimestamp,
    restorePhase:      restore.restorePhase,
    failureCondition:  restore.failureCondition,
    get restoreProgress() {
      return restore.restoreProgress;
    },
  };
}

export default {
  name:       'HarvesterVmRestores',
  components: {
    Banner, ButtonGroup, RestoreStatus, SortableTable
  },
  inheritAttrs: false,

  data() {
    return { headers, phase: 'restoring' };
  },

  async fetch() {
    // The VM list may have cached just one page of restores. Watch the collection once, including targets without a VM.
    await this.$store.dispatch('harvester/findAll', { type: HCI.RESTORE, opt: { force: true } });
  },

  computed: {
    selectedId() {
      return this.$route.query.restore;
    },

    // A new VM may be in a different namespace from the backup. Keep the requested restore visible across filters.
    selected() {
      return this.selectedId && this.$store.getters['harvester/byId'](HCI.RESTORE, this.selectedId);
    },

    restores() {
      const rows = this.$store.getters['harvester/all'](HCI.RESTORE);
      const namespaces = countedNamespaces(this.$store.getters);

      if (!namespaces) {
        return rows;
      }

      const visible = new Set(namespaces);

      return rows.filter((row) => visible.has(row.metadata.namespace) && !row.isSystemResource);
    },

    filters() {
      const counts = {
        restoring: 0, failed: 0, completed: 0, all: this.restores.length,
      };

      for (const restore of this.restores) {
        counts[restore.restorePhase]++;
      }

      return Object.entries(counts).map(([value, count]) => ({
        value,
        label: `${ this.t(`harvester.restore.phase.${ value }`) } (${ count })`,
      }));
    },

    filteredRestores() {
      const rows = this.phase === 'all' ? this.restores : this.restores.filter((row) => row.restorePhase === this.phase);

      return rows.map(restoreRow);
    },
  },
};
</script>

<template>
  <div>
    <h1 class="mb-20">
      {{ t('harvester.restore.label') }}
    </h1>
    <Banner
      v-if="$fetchState.error"
      color="error"
      :label="t('harvester.restore.unavailable')"
    />
    <template v-else>
      <div
        v-if="selectedId && (selected || !$fetchState.pending)"
        class="selected-restore mb-20"
      >
        <template v-if="selected">
          <div>
            <div class="text-muted">
              {{ t('harvester.restore.selected') }}
            </div>
            <strong>{{ selected.metadata.namespace }}/{{ selected.spec.target.name }}</strong>
            <div class="text-muted">
              {{ t('harvester.backup.restore.backup') }} {{ selected.sourceBackup }}
            </div>
          </div>
          <div role="status">
            <RestoreStatus :restore="selected" />
            <div
              v-if="selected.progressCondition?.status === 'True'"
              class="text-muted mt-5"
            >
              {{ selected.progressCondition.message }}
            </div>
          </div>
        </template>
        <span v-else>{{ t('harvester.restore.missing') }}</span>
        <button
          type="button"
          class="btn role-link"
          :aria-label="t('harvester.restore.close')"
          @click="$router.replace({ query: { ...$route.query, restore: undefined } })"
        >
          <i class="icon icon-x" />
        </button>
      </div>
      <SortableTable
        :rows="filteredRestores"
        :headers="headers"
        :loading="$fetchState.pending"
        :no-rows-key="phase === 'restoring' ? 'harvester.restore.noActive' : 'sortableTable.noRows'"
        key-field="id"
        :table-actions="false"
        :row-actions="false"
        :sub-rows-description="false"
        :paging="true"
        :rows-per-page="25"
        default-sort-by="age"
      >
        <template #header-left>
          <ButtonGroup
            v-model:value="phase"
            :options="filters"
            size="medium"
          />
        </template>
        <template #cell:target="{row}">
          <router-link
            replace
            :to="{ query: { ...$route.query, restore: row.id } }"
          >
            {{ row.target }}
          </router-link>
        </template>
        <template #cell:state="{row}">
          <RestoreStatus :restore="row" />
        </template>
        <template #cell:mode="{row}">
          {{ t(row.newVM ? 'harvester.action.restoreNewVM' : 'harvester.action.restoreExistingVM') }}
        </template>
      </SortableTable>
    </template>
  </div>
</template>

<style lang="scss" scoped>
.selected-restore {
  display: flex;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
  padding: 12px 16px;
  border: 1px solid var(--border);
  border-radius: var(--border-radius);
  overflow-wrap: anywhere;

  strong {
    display: block;
    margin: 4px 0;
    font-size: 16px;
  }

  button {
    margin-left: auto;
  }
}
</style>
