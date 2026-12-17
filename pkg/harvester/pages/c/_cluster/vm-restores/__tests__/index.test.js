import { mount, RouterLinkStub } from '@vue/test-utils';
import { nextTick, reactive } from 'vue';
import SortableTable from '@shell/components/SortableTable';
import { HCI } from '../../../../../types';
import Restore from '../../../../../models/harvesterhci.io.virtualmachinerestore';
import RestoreList from '../index.vue';

jest.mock('../../../../../models/harvester', () => ({ __esModule: true, default: class {} }));

function restore(index, namespace = 'default') {
  return Object.assign(Object.create(Restore.prototype), {
    id:                `${ namespace }/restore-${ index }`,
    metadata:          { namespace, name: `restore-${ index }` },
    creationTimestamp: index,
    spec:              {
      target:                        { name: `vm-${ index }` },
      newVM:                         index % 2 === 0,
      virtualMachineBackupNamespace: 'backups',
      virtualMachineBackupName:      `source-${ index }`,
    },
  });
}

function mountList(rows, selected) {
  const store = {
    dispatch: jest.fn(),
    getters:  {
      'i18n/t':         (key) => key,
      'i18n/exists':    () => true,
      'prefs/get':      () => false,
      'features/get':   () => false,
      'harvester/all':  (type) => (type === HCI.RESTORE ? rows : []),
      'harvester/byId': (type, id) => rows.find((row) => row.id === id),
      currentProduct:   { inStore: 'harvester', hideSystemResources: true },
      namespaces:       () => ({ default: true }),
    },
  };
  const wrapper = mount(RestoreList, {
    global: {
      mocks: {
        $store:      store,
        $route:      { query: { restore: selected }, params: {} },
        $router:     { replace: jest.fn() },
        $fetchState: { pending: false },
        t:           (key) => key,
      },
      provide: { store },
      stubs:   { RouterLink: RouterLinkStub, LiveDate: true },
    },
  });

  return {
    wrapper, store, table: wrapper.getComponent(SortableTable)
  };
}

describe('page: VM restore progress', () => {
  it('shows the VMR total and updates it independently of volume progress', async() => {
    const row = restore(1);

    row.status = {
      complete:   false,
      progress:   99,
      conditions: [
        {
          type: 'InProgress', status: 'True', message: 'Restoring volumes'
        },
        {
          type: 'Ready', status: 'False', message: 'Restoring volumes'
        },
      ],
      restores: [{ volumeName: 'disk-1', progress: 25 }, { volumeName: 'disk-2', progress: 75 }],
    };
    const rows = reactive([row]);
    const { wrapper, table } = mountList(rows, row.id);
    const selected = wrapper.get('.selected-restore');

    expect(selected.text()).toContain('99%');
    expect(table.text()).toContain('99%');
    expect(table.text()).not.toContain('50%');
    expect(table.find('[role="progressbar"]').exists()).toBe(true);

    rows[0].status.progress = 100;
    await nextTick();
    expect(selected.text()).toContain('100%');
    expect(table.text()).toContain('100%');
    expect(selected.text()).toContain('harvester.restore.phase.restoring');

    rows[0].status.complete = true;
    await nextTick();
    expect(selected.text()).toContain('harvester.restore.phase.completed');
    expect(table.vm.totalRows).toBe(0);
    expect(selected.find('[role="progressbar"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('tracks one thousand restores with a single collection watch and a bounded page', async() => {
    const rows = reactive(Array.from({ length: 1000 }, (_, i) => restore(i)));
    const { wrapper, store, table } = mountList(rows, rows[0].id);

    await RestoreList.fetch.call(wrapper.vm);

    expect(store.dispatch.mock.calls).toStrictEqual([['harvester/findAll', { type: HCI.RESTORE, opt: { force: true } }]]);
    expect(table.vm.totalPages).toBe(40);
    expect(table.findAll('.restore-status')).toHaveLength(25);
    expect(table.text()).toContain('harvester.restore.phase.restoring (1000)');
    expect(table.text()).toContain('harvester.action.restoreNewVM');
    expect(table.text()).toContain('harvester.action.restoreExistingVM');
    expect(wrapper.get('.selected-restore').text()).toContain('default/vm-0');

    table.vm.searchQuery = 'source-125';
    await nextTick();
    expect(table.vm.totalRows).toBe(1);
    expect(table.text()).toContain('vm-125');

    rows.forEach((row, index) => {
      row.status = { progress: index % 100 };
    });
    await nextTick();
    expect(table.text()).toContain('25%');

    // Retained records must not crowd an active restore off the first page.
    table.vm.searchQuery = '';
    rows.slice(1).forEach((row) => {
      row.status.complete = true;
    });
    await nextTick();
    expect(table.vm.totalRows).toBe(1);
    expect(table.text()).toContain('harvester.restore.phase.completed (999)');
    expect(table.getComponent(RouterLinkStub).props('to')).toStrictEqual({ query: { restore: rows[0].id } });
    expect(store.dispatch).toHaveBeenCalledTimes(1);

    wrapper.unmount();
  });

  it('moves finished restores out of the active view without exposing resource actions or deleting them', async() => {
    const rows = reactive([restore(1), restore(2)]);
    const remove = jest.fn();

    rows[0].remove = remove;
    rows[0].availableActions = [{
      action: 'remove', enabled: true, bulkable: true
    }];
    rows[1].status = { complete: true };
    const { wrapper, table, store } = mountList(rows, rows[0].id);

    expect(table.vm.totalRows).toBe(1);
    expect(table.props('tableActions')).toBe(false);
    expect(table.props('rowActions')).toBe(false);
    expect(table.props('rows')[0]).not.toHaveProperty('availableActions');
    expect(table.props('rows')[0]).not.toHaveProperty('remove');
    expect(wrapper.get('.selected-restore').text()).toContain('backups/source-1');
    expect(wrapper.text()).not.toContain(rows[0].id);

    rows[0].status = { complete: true };
    await nextTick();
    expect(table.vm.totalRows).toBe(0);
    expect(wrapper.get('.selected-restore').text()).toContain('harvester.restore.phase.completed');

    await wrapper.get('.selected-restore button').trigger('click');
    expect(wrapper.vm.$router.replace).toHaveBeenCalledWith({ query: { restore: undefined } });
    await wrapper.get('[data-testid="button-group-child-2"]').trigger('click');
    expect(table.vm.totalRows).toBe(2);
    expect(table.text()).toContain('vm-1');
    expect(remove).not.toHaveBeenCalled();
    expect(store.dispatch).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('shows the requested restore before the VM exists, even outside the current namespace filter', async() => {
    const rows = reactive([restore(2), restore(2, 'other')]);
    const { wrapper, table } = mountList(rows, 'other/restore-2');
    const selected = wrapper.get('.selected-restore');

    expect(table.vm.totalRows).toBe(1);
    expect(selected.text()).toContain('other/vm-2');
    expect(selected.text()).toContain('harvester.restore.phase.restoring');
    expect(selected.text()).toContain('0%');

    rows[1].status = {
      progress: 100, complete: false, conditions: [{ type: 'Ready', status: 'False' }]
    };
    await nextTick();
    expect(selected.text()).toContain('100%');
    expect(selected.text()).toContain('harvester.restore.phase.restoring');
    expect(selected.text()).not.toContain('generic.completed');

    rows[1].status.complete = true;
    await nextTick();
    expect(selected.text()).toContain('harvester.restore.phase.completed');
    expect(selected.find('[role="progressbar"]').exists()).toBe(false);

    rows.pop();
    await nextTick();
    expect(selected.text()).toContain('harvester.restore.missing');
    wrapper.unmount();
  });

  it('updates phase filters and shows a failure even when the backend has no error message', async() => {
    const rows = reactive([restore(1), restore(2), restore(3)]);
    const { wrapper, table } = mountList(rows, rows[0].id);
    const failure = {
      type: 'InProgress', status: 'False', reason: 'Error'
    };

    rows[0].status = { progress: 100, conditions: [{ ...failure, message: 'exceeded quota' }] };
    rows[1].status = { conditions: [failure] };
    rows[2].status = { complete: true, conditions: [failure] };
    await nextTick();

    expect(wrapper.get('.selected-restore').text()).toContain('exceeded quota');
    expect(table.text()).toContain('harvester.restore.phase.failed (2)');
    expect(table.text()).toContain('harvester.restore.phase.completed (1)');
    await wrapper.get('[data-testid="button-group-child-1"]').trigger('click');
    expect(table.vm.totalRows).toBe(2);
    expect(table.find('[role="progressbar"]').exists()).toBe(false);

    rows[0].status = {
      conditions: [{
        type: 'InProgress', status: 'True', message: 'Retrying'
      }]
    };
    await nextTick();
    expect(table.vm.totalRows).toBe(1);
    expect(wrapper.get('.selected-restore').text()).toContain('harvester.restore.phase.restoring');
    expect(wrapper.get('.selected-restore').text()).toContain('Retrying');
    wrapper.unmount();
  });
});
