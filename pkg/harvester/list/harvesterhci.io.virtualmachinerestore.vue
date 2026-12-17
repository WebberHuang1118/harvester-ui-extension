<script>
import { Banner } from '@components/Banner';
import ButtonGroup from '@shell/components/ButtonGroup';
import SortableTable from '@shell/components/SortableTable';
import { AGE } from '@shell/config/table-headers';
import RestoreStatus from '../components/RestoreStatus.vue';
import { countedNamespaces } from '../store/harvester-store/getters';
import { HCI } from '../types';

const headers = [
  {
    name:     'target',
    labelKey: 'harvester.tableHeaders.targetVm',
    value:    'spec.target.name',
    sort:     'spec.target.name',
    search:   ['spec.target.name', 'id'],
  },
  {
    name:     'namespace',
    labelKey: 'tableHeaders.namespace',
    value:    'metadata.namespace',
    sort:     'metadata.namespace',
  },
  {
    name:     'state',
    labelKey: 'tableHeaders.state',
    value:    'restorePhase',
    sort:     ['restorePhase', 'status.progress'],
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
    value:    'spec.newVM',
    sort:     'spec.newVM',
    search:   false,
  },
  AGE,
];

export default {
  name:       'HarvesterListRestore',
  components: {
    Banner, ButtonGroup, RestoreStatus, SortableTable
  },
  inheritAttrs: false,

  data() {
    return { headers, phase: 'all' };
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
        all: this.restores.length, restoring: 0, failed: 0, completed: 0,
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
      if (this.phase === 'all') {
        return this.restores;
      }

      return this.restores.filter((row) => row.restorePhase === this.phase);
    },
  },
};
</script>

<template>
  <div>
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
              {{ selected.id }}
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
            {{ row.spec.target.name }}
          </router-link>
        </template>
        <template #cell:state="{row}">
          <RestoreStatus :restore="row" />
        </template>
        <template #cell:mode="{row}">
          {{ t(row.spec.newVM ? 'harvester.action.restoreNewVM' : 'harvester.action.restoreExistingVM') }}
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
