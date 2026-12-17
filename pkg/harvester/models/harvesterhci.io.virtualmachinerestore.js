import { HCI } from '../types';
import { BACKUP_TYPE } from '../config/types';
import HarvesterResource from './harvester';

export default class HciVmRestore extends HarvesterResource {
  get isComplete() {
    return this.status?.complete === true;
  }

  get progressCondition() {
    if (this.isComplete) {
      return undefined;
    }

    return this.status?.conditions?.find((c) => c.type === 'InProgress');
  }

  get failureCondition() {
    // The controller leaves complete unset on failure. Ready=False is also normal during retries.
    const condition = this.progressCondition;

    return condition?.status === 'False' && condition.reason === 'Error' ? condition : undefined;
  }

  get restorePhase() {
    if (this.isComplete) {
      return 'completed';
    }

    return this.failureCondition ? 'failed' : 'restoring';
  }

  get restoreProgress() {
    if (this.failureCondition) {
      return {};
    }

    return {
      type:       'restore',
      percentage: this.status?.progress ?? 0,
      complete:   this.isComplete,
      details:    { volumes: this.status?.restores || [] },
    };
  }

  get sourceBackup() {
    const namespace = this.spec.virtualMachineBackupNamespace || this.metadata.namespace;

    return `${ namespace }/${ this.spec.virtualMachineBackupName }`;
  }

  get fromSnapshot() {
    const backup = this.$getters['byId'](HCI.BACKUP, this.sourceBackup);

    return backup?.spec?.type === BACKUP_TYPE.SNAPSHOT;
  }

  get pvcNames() {
    const restores = this?.status?.restores || [];
    const out = restores.map( (O) => O?.persistentVolumeClaimSpec?.name);

    return out;
  }

  get customValidationRules() {
    const isNew = this.spec?.newVM;

    const rules = [{
      nullable:       false,
      path:           'spec.target.name',
      required:       true,
      minLength:      1,
      maxLength:      63,
      translationKey: 'harvester.fields.virtualName',
    }, {
      nullable:       false,
      path:           'spec.virtualMachineBackupName',
      required:       true,
      translationKey: 'harvester.backup.restore.backup',
    }];

    if (!isNew) {
      rules.push({
        path:           'spec.deletionPolicy',
        required:       true,
        type:           'string',
        translationKey: 'harvester.backup.restore.deletePreviousVolumes',
      });
    }

    return rules;
  }
}
