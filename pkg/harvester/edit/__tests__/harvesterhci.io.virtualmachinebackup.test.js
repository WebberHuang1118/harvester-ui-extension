import RestoreForm from '../harvesterhci.io.virtualmachinebackup.vue';
import RestoreDialog from '../../dialog/HarvesterRestoreDialog.vue';
import { HCI } from '../../types';
import { featureEnabled } from '../../utils/feature-flags';

function context({ restoreNewVm = true, version = 'v1.10.0', canList = true } = {}) {
  const restore = {
    metadata:            {},
    spec:                { target: {} },
    notifyGeneratedName: jest.fn(),
    save:                jest.fn(async() => {
      restore.id = 'target/restore-daily-12345';
    })
  };
  const ctx = {
    $router: { push: jest.fn() },
    $store:  {
      dispatch: jest.fn().mockResolvedValue(restore),
      getters:  {
        productId:                            'harvester',
        'harvester-common/getFeatureEnabled': (feature) => featureEnabled(feature, version),
        'harvester/canList':                  (type) => type === HCI.RESTORE && canList,
      },
    },
    name:            'vm1',
    namespace:       'target',
    backupNamespace: 'source',
    backupName:      'daily',
    restoreResource: restore,
    restoreNewVm,
    update:          RestoreForm.methods.update,
    doneRoute:       'harvester-c-cluster-resource',
  };

  return {
    ctx, restore, button: jest.fn()
  };
}

describe('opening a VM restore', () => {
  it.each([true, false])('opens the saved restore by namespace and generated name for newVM=%s', async(restoreNewVm) => {
    const { ctx, restore, button } = context({ restoreNewVm });

    await RestoreForm.methods.saveRestore.call(ctx, button);

    expect(button).toHaveBeenCalledWith(true);
    expect(!!restore.spec.newVM).toBe(restoreNewVm);
    expect(restore.spec.virtualMachineBackupNamespace).toBe('source');
    expect(restore.notifyGeneratedName).not.toHaveBeenCalled();
    expect(ctx.$router.push).toHaveBeenCalledWith({
      name:   'harvester-c-cluster-resource',
      params: { resource: HCI.RESTORE },
      query:  { restore: 'target/restore-daily-12345' },
    });
  });

  it.each([{ version: 'v1.9.1' }, { canList: false }])('keeps the original confirmation when tracking is unavailable (%j)', async(options) => {
    const { ctx, restore, button } = context(options);

    await RestoreForm.methods.saveRestore.call(ctx, button);

    expect(restore.notifyGeneratedName).toHaveBeenCalledTimes(1);
    expect(ctx.$router.push).toHaveBeenCalledWith({ name: ctx.doneRoute, params: { resource: HCI.VM } });
  });

  it('stays on the form when the server rejects the restore', async() => {
    const { ctx, restore, button } = context();

    restore.save.mockRejectedValue(new Error('quota exceeded'));
    await RestoreForm.methods.saveRestore.call(ctx, button);

    expect(button).toHaveBeenCalledWith(false);
    expect(ctx.$router.push).not.toHaveBeenCalled();
  });

  it('tracks the restore created by the VM action even when it returns no response body', async() => {
    const { ctx, button } = context();
    const doAction = jest.fn().mockResolvedValue({ _status: 204 });
    const dialog = {
      ...ctx,
      actionResource: { metadata: { namespace: 'target' }, doAction },
      close:          RestoreDialog.methods.close,
      $emit:          jest.fn(),
    };

    await RestoreDialog.methods.saveRestore.call(dialog, button);

    const { name } = doAction.mock.calls[0][1];

    expect(ctx.$router.push).toHaveBeenCalledWith({
      name:   'harvester-c-cluster-resource',
      params: { resource: HCI.RESTORE },
      query:  { restore: `target/${ name }` },
    });
    expect(dialog.$emit).toHaveBeenCalledWith('close');
    expect(button).toHaveBeenCalledWith(true);
  });
});
