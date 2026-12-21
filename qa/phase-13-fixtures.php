<?php

declare(strict_types=1);

// Local tooling only. Invoke this from the backend project with its dependencies installed.
if (PHP_SAPI !== 'cli' || getenv('SMS_SYNTHETIC_QA') !== '1' || getenv('APP_ENV') !== 'local'
    || getenv('DB_CONNECTION') !== 'sqlite' || !is_file(getenv('DB_DATABASE') ?: '')
    || !str_starts_with(basename(getenv('DB_DATABASE')), 'sms-qa-') || in_array('..', explode('/', getenv('DB_DATABASE')), true)) {
    throw new RuntimeException('Use only an explicitly opted-in, disposable local sms-qa-*.sqlite database.');
}

require getcwd().'/vendor/autoload.php';
$app = require getcwd().'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if (!$app->environment('local') || Illuminate\Support\Facades\DB::getDriverName() !== 'sqlite'
    || realpath((string) Illuminate\Support\Facades\DB::connection()->getDatabaseName()) !== realpath(getenv('DB_DATABASE'))
    || App\Models\User::query()->exists() || App\Models\School::query()->exists()) {
    throw new RuntimeException('The QA seed requires a sandboxed empty, migrated database.');
}

$password = getenv('SMS_QA_PASSWORD');
if (!is_string($password) || strlen($password) < 16) {
    throw new RuntimeException('Set an ephemeral SMS_QA_PASSWORD of at least 16 characters.');
}
Illuminate\Support\Facades\DB::transaction(function () use ($password): void {
    $school = App\Domain\Access\AccessCatalog::initialize();
    $school->update(['name' => 'Fictional Phase 13 QA School']);
    foreach (['staff' => App\Models\Role::ADMINISTRATOR, 'parent' => 'parent'] as $handle => $slug) {
        $user = $school->users()->create([
            'name' => 'Fictional QA '.ucfirst($handle), 'email' => $handle.'@sms-qa.example.test',
            'password' => $password, 'is_active' => true,
        ]);
        $user->roles()->attach($school->roles()->where('slug', $slug)->value('id'));
    }
});
echo "Fictional QA school and two local accounts created.\n";
