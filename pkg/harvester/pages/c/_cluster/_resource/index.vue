<script>
import ResourceList from '@shell/components/ResourceList/index.vue';
import { RcButton } from '@components/RcButton';
import { HCI } from '../../../../types';
import { restoreLocation } from '../../../../utils/backup';

export default {
  name:       'HarvesterResourcedList',
  components: { ResourceList, RcButton },
  computed:   {
    restoreLocation() {
      return this.$route.params.resource === HCI.VM && restoreLocation(this.$store.getters);
    },
  },
};
</script>

<template>
  <ResourceList>
    <template #extraActions>
      <RcButton
        v-if="restoreLocation"
        variant="secondary"
        size="large"
        :to="restoreLocation"
      >
        {{ t('harvester.restore.view') }}
      </RcButton>
    </template>
  </ResourceList>
</template>
