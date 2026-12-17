import { mount } from '@vue/test-utils';
import ProgressBar from '../HarvesterBackupProgressBar.vue';

describe('backup and restore progress', () => {
  it('uses explicit completion for restores and keeps the percentage fallback for backups', async() => {
    const wrapper = mount(ProgressBar, {
      props: {
        value: {
          type: 'restore', percentage: 100, complete: false
        }
      }
    });

    expect(wrapper.text()).toBe('100%');
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(true);

    await wrapper.setProps({
      value: {
        type: 'restore', percentage: 85, complete: true
      }
    });
    expect(wrapper.text()).toContain('generic.completed');

    await wrapper.setProps({ value: { type: 'backup', percentage: 100 } });
    expect(wrapper.text()).toContain('generic.completed');

    await wrapper.setProps({ value: { type: 'backup', percentage: 65 } });
    expect(wrapper.text()).toBe('65%');

    wrapper.unmount();
  });
});
