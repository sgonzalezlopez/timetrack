$(function () {
    const modal = $('#RegistryNewSkaterModal')
    if (!modal.length) return

    const form = $('#RegistryNewSkaterForm')
    const saveButton = $('#RegistryNewSkater_save')
    const errorMessage = $('#RegistryNewSkater_error')
    let saving = false
    let countriesLoaded = false

    modal.on('show.bs.modal', function () {
        if (saving) return
        form[0].reset()
        form.find('select').val('').trigger('change')
        errorMessage.prop('hidden', true).text('')

        if (!countriesLoaded) {
            countriesLoaded = true
            getCountries().then(function (countries) {
                const country = $('#RegistryNewSkater_country')
                countries.forEach(function (item) { country.append(new Option(item.text, item.id)) })
            }).catch(function () {
                countriesLoaded = false
                errorMessage.text(modal.attr('data-countries-error')).prop('hidden', false)
            })
        }
    })

    modal.on('shown.bs.modal', function () {
        form.find('.select2').select2({ dropdownParent: modal, width: '100%' })
        $('#RegistryNewSkater_name').trigger('focus')
    })

    modal.on('hide.bs.modal', function (event) {
        if (saving) event.preventDefault()
    })

    form.on('submit', async function (event) {
        event.preventDefault()
        if (saving) return

        for (const field of ['name', 'lastname']) {
            const input = $('#RegistryNewSkater_' + field)
            input.val(input.val().trim())
        }
        if (!form[0].reportValidity()) return

        const values = core.forms.parse('RegistryNewSkaterForm')
        saving = true
        saveButton.prop('disabled', true)
        errorMessage.prop('hidden', true).text('')
        try {
            const item = await $.ajax({ type: 'POST', url: '/api/skater', data: values, dataType: 'json' })
            if (!item || !item._id) throw new Error('Missing created skater')
            const skater = $('#RegistryForm #skater')
            skater.find('option').filter(function () { return this.value === String(item._id) }).remove()
            skater.attr('data-value', item._id)
            skater.append(new Option(item.fullname || [item.name, item.lastname].filter(Boolean).join(' '), item._id, true, true))
                .val(item._id).trigger('change')
            saving = false
            bootstrap.Modal.getOrCreateInstance(modal[0]).hide()
        } catch (error) {
            errorMessage.text(modal.attr('data-save-error')).prop('hidden', false)
        } finally {
            saving = false
            saveButton.prop('disabled', false)
        }
    })
})
